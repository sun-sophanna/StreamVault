import { randomBytes } from "node:crypto";
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User } from "../users/user.entity";
import { UserRole } from "@streamvault/shared";
import { TelegramLink } from "./telegram-link.entity";
import { TelegramLinkCode } from "./telegram-link-code.entity";
import { AuditLog } from "../audit/audit-log.entity";

@Injectable()
export class TelegramLinkService {
  constructor(
    @InjectRepository(TelegramLink)
    private readonly links: Repository<TelegramLink>,
    @InjectRepository(TelegramLinkCode)
    private readonly codes: Repository<TelegramLinkCode>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async createCode(userId: string): Promise<{ code: string; expiresAt: Date }> {
    const code = randomBytes(6).toString("hex").toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await this.codes.delete({ userId });
    await this.codes.save({ code, userId, expiresAt });
    return { code, expiresAt };
  }

  async consumeCode(
    code: string,
    telegramUserId: string,
  ): Promise<TelegramLink> {
    return this.codes.manager.transaction(async (manager) => {
      const codes = manager.getRepository(TelegramLinkCode);
      const record = await codes.findOne({
        where: { code: code.toUpperCase() },
        lock: { mode: "pessimistic_write" },
      });
      if (!record || record.expiresAt.getTime() <= Date.now())
        throw new NotFoundException("Link code is invalid or expired");
      const links = manager.getRepository(TelegramLink);
      const existing = await links.findOne({
        where: [{ userId: record.userId }, { telegramUserId }],
      });
      if (
        existing &&
        (existing.userId !== record.userId ||
          existing.telegramUserId !== telegramUserId)
      ) {
        throw new ConflictException(
          "Telegram account is already linked elsewhere",
        );
      }
      const link =
        existing ?? links.create({ userId: record.userId, telegramUserId });
      const saved = await links.save(link);
      await manager.getRepository(User).update({ id: record.userId }, { telegramUserId });
      await manager.getRepository(AuditLog).save({ actorId: record.userId, action: "user.telegram_link", targetType: "user", targetId: record.userId, details: { before: { telegramUserId: existing?.telegramUserId ?? null }, after: { telegramUserId } } });
      await codes.delete(record.code);
      return saved;
    });
  }

  async findUser(telegramUserId: string): Promise<TelegramLink | null> {
    const link = await this.links.findOneBy({ telegramUserId });
    if (!link) return null;
    const user = await this.users.findOneBy({ id: link.userId });
    return user && [UserRole.Admin, UserRole.Editor].includes(user.role)
      ? link
      : null;
  }

  async status(
    userId: string,
  ): Promise<{ linked: boolean; linkedAt: Date | null }> {
    const link = await this.links.findOneBy({ userId });
    return { linked: Boolean(link), linkedAt: link?.linkedAt ?? null };
  }
}
