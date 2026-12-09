import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuditLog } from "./audit-log.entity";

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
  ) {}

  async record(
    actorId: string,
    action: string,
    targetType: string,
    targetId: string | null,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    await this.logs.save(
      this.logs.create({ actorId, action, targetType, targetId, details }),
    );
  }

  list(limit = 100): Promise<AuditLog[]> {
    return this.logs.find({
      order: { createdAt: "DESC" },
      take: Math.min(limit, 500),
    });
  }
}
