import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { UserCreatedVia, UserLocale, UserRole, UserStatus } from "@streamvault/shared";
import * as argon2 from "argon2";
import { isUUID } from "class-validator";
import { DataSource, QueryFailedError, Repository } from "typeorm";
import { User } from "../users/user.entity";
import {
  AuthResult,
  PublicUser,
  RefreshClaims,
  TokenPair,
  toPublicUser,
} from "./auth.types";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { SettingsService } from "../settings/settings.service";
import { ForbiddenException } from "@nestjs/common";
import { PlayerPreferencesDto } from "./dto/player-preferences.dto";
import { isAccountBlocked } from "./account-status";
import { Role } from "../users/role.entity";
import { AuthSession } from "../users/auth-session.entity";
import { TelegramLink } from "../telegram/telegram-link.entity";
import { AuditLog } from "../audit/audit-log.entity";
import { validateTelegramAuth, type TelegramIdentity } from "./telegram-auth";

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  async register(dto: RegisterDto, ip?: string, userAgent?: string): Promise<AuthResult> {
    if (!(await this.settings.registrationOpen()))
      throw new ForbiddenException("Registration is closed");
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password);
    let user: User;
    try {
      user = await this.dataSource.transaction(async (manager) => {
        await manager.query("SELECT pg_advisory_xact_lock($1)", [7253201]);
        const adminCount = await manager.count(User, { where: { role: UserRole.Admin } });
        const role = adminCount === 0 ? UserRole.Admin : UserRole.Viewer;
        const roleRecord = await manager.getRepository(Role).findOneBy({ name: role });
        const created = manager.create(User, {
          email,
          passwordHash,
          role,
          roleId: roleRecord?.id ?? null,
          locale: dto.locale ?? UserLocale.Khmer,
          refreshTokenHash: null,
        });
        return manager.save(created);
      });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === "23505"
      ) {
        throw new ConflictException("Email already registered");
      }
      throw error;
    }
    const tokens = await this.issueTokens(user, this.users, undefined, ip, userAgent);
    return { user: toPublicUser(user), ...tokens };
  }

  async login(dto: LoginDto, ip?: string, userAgent?: string): Promise<AuthResult> {
    const user = await this.users.findOneBy({
      email: dto.email.trim().toLowerCase(),
    });
    if (
      !user ||
      isAccountBlocked(user) ||
      !(await argon2.verify(user.passwordHash, dto.password))
    ) {
      throw new UnauthorizedException("Invalid credentials");
    }
    if (user.status === UserStatus.Suspended && user.statusUntil && user.statusUntil <= new Date()) {
      user.status = UserStatus.Active;
      user.statusReason = null;
      user.statusUntil = null;
      user.disabledAt = null;
    }
    user.lastLoginAt = new Date();
    user.lastLoginIp = ip ?? null;
    await this.users.save(user);
    const tokens = await this.issueTokens(user, this.users, undefined, ip, userAgent);
    return { user: toPublicUser(user), ...tokens };
  }

  private telegramIdentity(data: string, kind: "mini" | "widget"): TelegramIdentity {
    const token = this.config.get<string>("TELEGRAM_BOT_TOKEN");
    if (!token) throw new UnauthorizedException("Telegram authentication unavailable");
    return validateTelegramAuth(data, token, kind);
  }

  async loginTelegram(data: string, kind: "mini" | "widget", ip?: string, userAgent?: string): Promise<AuthResult> {
    const identity = this.telegramIdentity(data, kind);
    return this.dataSource.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`telegram:${identity.id}`]);
      const users = manager.getRepository(User);
      const links = manager.getRepository(TelegramLink);
      const link = await links.findOneBy({ telegramUserId: identity.id });
      let user = link ? await users.findOneBy({ id: link.userId }) : await users.findOneBy({ telegramUserId: identity.id });
      if (link && !user) throw new UnauthorizedException("Account unavailable");
      if (!user) {
        const viewer = await manager.getRepository(Role).findOneBy({ name: UserRole.Viewer });
        user = await users.save(users.create({
          email: `telegram-${identity.id}@telegram.invalid`,
          displayName: identity.displayName,
          passwordHash: await argon2.hash(randomUUID()),
          telegramUserId: identity.id,
          createdVia: UserCreatedVia.Telegram,
          role: UserRole.Viewer,
          roleId: viewer?.id ?? null,
          locale: identity.languageCode?.startsWith("en") ? UserLocale.English : UserLocale.Khmer,
          refreshTokenHash: null,
        }));
      }
      if (isAccountBlocked(user)) throw new UnauthorizedException("Account unavailable");
      if (!link) await links.save(links.create({ userId: user.id, telegramUserId: identity.id }));
      user.lastLoginAt = new Date();
      user.lastLoginIp = ip ?? null;
      await users.save(user);
      return { user: toPublicUser(user), ...await this.issueTokens(user, users, undefined, ip, userAgent) };
    });
  }

  async linkTelegram(userId: string, data: string, kind: "mini" | "widget"): Promise<{ linked: true }> {
    const identity = this.telegramIdentity(data, kind);
    await this.dataSource.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`telegram:${identity.id}`]);
      const links = manager.getRepository(TelegramLink);
      const users = manager.getRepository(User);
      const [byTelegram, byUser, claimedUser, user] = await Promise.all([
        links.findOneBy({ telegramUserId: identity.id }), links.findOneBy({ userId }),
        users.findOneBy({ telegramUserId: identity.id }), users.findOneBy({ id: userId }),
      ]);
      if (!user || isAccountBlocked(user)) throw new UnauthorizedException("Account unavailable");
      if ((byTelegram && byTelegram.userId !== userId) || (byUser && byUser.telegramUserId !== identity.id) ||
        (claimedUser && claimedUser.id !== userId)) throw new ConflictException("Telegram account is already linked");
      if (!byTelegram) await links.save(links.create({ userId, telegramUserId: identity.id }));
      await users.update({ id: userId }, { telegramUserId: identity.id });
      await manager.getRepository(AuditLog).save({ actorId: userId, action: "user.telegram_link", targetType: "user", targetId: userId,
        details: { before: { telegramUserId: user.telegramUserId }, after: { telegramUserId: identity.id } } });
    });
    return { linked: true };
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    let claims: RefreshClaims;
    try {
      claims = await this.jwt.verifyAsync<RefreshClaims>(refreshToken, {
        secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Invalid refresh token");
    }
    if (claims.type !== "refresh" || !isUUID(claims.sub)) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(User);
      const user = await repository
        .createQueryBuilder("user")
        .setLock("pessimistic_write")
        .where("user.id = :id", { id: claims.sub })
        .getOne();
      if (
        !user ||
        isAccountBlocked(user) ||
        (claims.ver ?? 0) !== user.authTokenVersion
      ) {
        throw new UnauthorizedException("Invalid refresh token");
      }
      let session: AuthSession | undefined;
      if (claims.sid) {
        session = await manager.getRepository(AuthSession).createQueryBuilder("session")
          .setLock("pessimistic_write")
          .where("session.id = :id AND session.userId = :userId", { id: claims.sid, userId: user.id })
          .getOne() ?? undefined;
        if (!session || session.revokedAt || !session.refreshTokenHash ||
          !(await argon2.verify(session.refreshTokenHash, refreshToken)))
          throw new UnauthorizedException("Invalid refresh token");
      } else if (!user.refreshTokenHash || !(await argon2.verify(user.refreshTokenHash, refreshToken))) {
        throw new UnauthorizedException("Invalid refresh token");
      }
      const tokens = await this.issueTokens(user, repository, session);
      return { user: toPublicUser(user), ...tokens };
    });
  }

  async logout(userId: string, sessionId?: string): Promise<void> {
    if (sessionId) {
      await this.dataSource.getRepository(AuthSession).update({ id: sessionId, userId }, { revokedAt: new Date(), refreshTokenHash: null });
    } else {
      await this.users.update({ id: userId }, { refreshTokenHash: null });
    }
  }

  async listUsers(): Promise<PublicUser[]> {
    const users = await this.users.find({ order: { createdAt: "ASC" } });
    return users.map(toPublicUser);
  }

  async savePlayerPreferences(userId: string, dto: PlayerPreferencesDto): Promise<PlayerPreferencesDto> {
    await this.users.update({ id: userId }, { playerPreferences: dto });
    return dto;
  }

  private async issueTokens(
    user: User,
    repository: Repository<User> = this.users,
    existingSession?: AuthSession,
    ip?: string,
    userAgent?: string,
  ): Promise<TokenPair> {
    const sessionRepository = repository.manager.getRepository(AuthSession);
    const session = existingSession ?? await sessionRepository.save(sessionRepository.create({
      userId: user.id, ip: ip ?? null, userAgent: userAgent?.slice(0, 500) ?? null,
      refreshTokenHash: null, lastUsedAt: new Date(), revokedAt: null,
    }));
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, type: "access", ver: user.authTokenVersion, sid: session.id } satisfies {
        sub: string;
        type: "access";
        ver: number;
        sid: string;
      },
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: this.config.getOrThrow<number>("JWT_ACCESS_TTL"),
      },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: user.id, type: "refresh", ver: user.authTokenVersion, sid: session.id, jti: randomUUID() },
      {
        secret: this.config.getOrThrow<string>("JWT_REFRESH_SECRET"),
        expiresIn: this.config.getOrThrow<number>("JWT_REFRESH_TTL"),
      },
    );
    const refreshTokenHash = await argon2.hash(refreshToken);
    await sessionRepository.update({ id: session.id }, { refreshTokenHash, lastUsedAt: new Date() });
    await repository.update({ id: user.id }, { refreshTokenHash });
    return { accessToken, refreshToken };
  }
}
