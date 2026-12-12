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
import { UserLocale, UserRole, UserStatus } from "@streamvault/shared";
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
        const count = await manager.count(User);
        const role = count === 0 ? UserRole.Admin : UserRole.Viewer;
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
