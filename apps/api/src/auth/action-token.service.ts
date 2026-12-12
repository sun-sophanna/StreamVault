import { Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import * as argon2 from "argon2";
import { DataSource } from "typeorm";
import { AuditLog } from "../audit/audit-log.entity";
import { AuthSession } from "../users/auth-session.entity";
import { User } from "../users/user.entity";
import { UserActionToken, type UserActionTokenKind } from "../users/user-action-token.entity";
import { EmailService } from "./email.service";
import { isAccountBlocked } from "./account-status";

export function hashActionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

@Injectable()
export class ActionTokenService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  async send(user: User, kind: UserActionTokenKind): Promise<void> {
    if (!this.email.configured) throw new ServiceUnavailableException("Email delivery is not configured");
    const token = randomBytes(32).toString("base64url");
    const repo = this.db.getRepository(UserActionToken);
    const record = await repo.save(repo.create({
      userId: user.id, kind, tokenHash: hashActionToken(token),
      expiresAt: new Date(Date.now() + (kind === "invite" ? 7 : 1) * 24 * 60 * 60 * 1000),
      consumedAt: null,
    }));
    try {
      await this.email.sendLink(user.email,
        kind === "invite" ? "Your StreamVault invitation" : "Reset your StreamVault password",
        kind === "invite" ? "/accept-invite" : "/reset-password", token);
    } catch (error) {
      await repo.delete(record.id);
      throw error;
    }
  }

  async requestReset(email: string): Promise<void> {
    if (!this.email.configured) throw new ServiceUnavailableException("Email delivery is not configured");
    const user = await this.db.getRepository(User).findOneBy({ email: email.trim().toLowerCase() });
    if (user && !isAccountBlocked(user)) await this.send(user, "reset");
  }

  async consume(token: string, kind: UserActionTokenKind, password: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(token)) throw new UnauthorizedException("Invalid link");
    const digest = hashActionToken(token);
    await this.db.transaction(async (manager) => {
      const record = await manager.getRepository(UserActionToken).createQueryBuilder("token")
        .setLock("pessimistic_write")
        .where("token.tokenHash = :digest AND token.kind = :kind", { digest, kind }).getOne();
      if (!record || record.consumedAt || record.expiresAt <= new Date())
        throw new UnauthorizedException("Invalid or expired link");
      const user = await manager.getRepository(User).findOneBy({ id: record.userId });
      if (!user) throw new UnauthorizedException("Invalid or expired link");
      user.passwordHash = await argon2.hash(password);
      user.mustChangePassword = false;
      user.emailVerifiedAt = new Date();
      user.authTokenVersion += 1;
      user.refreshTokenHash = null;
      await manager.getRepository(User).save(user);
      await manager.getRepository(AuthSession).update({ userId: user.id }, { revokedAt: new Date(), refreshTokenHash: null });
      record.consumedAt = new Date();
      await manager.getRepository(UserActionToken).save(record);
      await manager.getRepository(AuditLog).save({ actorId: user.id, action: kind === "invite" ? "user.accept_invite" : "user.reset_password", targetType: "user", targetId: user.id, details: { before: { mustChangePassword: true }, after: { mustChangePassword: false } } });
    });
  }
}
