import { ConflictException, Controller, Get, Inject, NotFoundException, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { UserRole, HlsStatus, FileStatus } from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuthenticatedRequest } from "../auth/auth.types";
import { FileEntity } from "../files/file.entity";
import { UploadSession, UploadStatus } from "../files/upload-session.entity";
import { JobListQueryDto } from "./admin-jobs.dto";
import { JobRecord } from "./job-record.entity";
import { JobTrackerService } from "./job-tracker.service";

@ApiTags("admin-jobs")
@ApiBearerAuth()
@Controller("admin/jobs")
@Roles(UserRole.Admin)
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminJobsController {
  constructor(@Inject(DataSource) private readonly db: DataSource, @Inject(JobTrackerService) private readonly tracker: JobTrackerService,
    @Inject(JwtService) private readonly jwt: JwtService, @Inject(ConfigService) private readonly config: ConfigService) {}

  @Post("board-ticket")
  async boardTicket(@Req() request: AuthenticatedRequest) {
    const token = await this.jwt.signAsync({ sub: request.user.id, ver: request.user.authTokenVersion, sid: request.sessionId,
      purpose: "bull-board" }, { secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"), expiresIn: "1m" });
    return { url: `/admin/queues?ticket=${encodeURIComponent(token)}` };
  }

  @Get()
  async list(@Query() query: JobListQueryDto) {
    const rows = this.db.getRepository(JobRecord).createQueryBuilder("job");
    if (query.queue) rows.andWhere("job.queue = :queue", { queue: query.queue });
    if (query.status) rows.andWhere("job.status = :status", { status: query.status });
    if (query.from) rows.andWhere("job.created_at >= :from", { from: query.from });
    if (query.to) rows.andWhere("job.created_at <= :to", { to: query.to });
    const [items, total] = await rows.orderBy("job.created_at", "DESC").skip((query.page - 1) * query.pageSize).take(query.pageSize).getManyAndCount();
    const failedCount = await this.db.getRepository(JobRecord).countBy({ status: "failed" });
    const unfinishedCount = await this.db.getRepository(JobRecord).countBy({ status: In(["waiting", "active", "delayed"]) });
    const recentFailed = await this.db.getRepository(JobRecord).find({ where: { status: "failed" }, order: { createdAt: "DESC" }, take: 5 });
    const queues = (await this.db.getRepository(JobRecord).createQueryBuilder("job").select("DISTINCT job.queue", "queue").orderBy("queue", "ASC").getRawMany<{ queue: string }>()).map((row) => row.queue);
    return { items, total, page: query.page, pageSize: query.pageSize, failedCount, unfinishedCount, recentFailed, queues };
  }

  @Get(":id")
  async detail(@Param("id") id: string) {
    const record = await this.db.getRepository(JobRecord).findOneBy({ id });
    if (!record) throw new NotFoundException("Job not found");
    return record;
  }

  @Post(":id/retry")
  async retry(@Param("id") id: string) {
    const record = await this.detail(id);
    if (record.status !== "failed") throw new ConflictException("Only failed jobs can be retried");
    const queue = this.tracker.queue(record.queue);
    const job = await queue?.getJob(record.bullJobId);
    if (!job) throw new NotFoundException("BullMQ job is no longer available");
    await job.retry();
    if (record.type === "transcode-hls" && record.targetId) await this.db.getRepository(FileEntity).update(record.targetId, { hlsStatus: HlsStatus.Queued });
    if (record.type === "transfer" && record.targetId) {
      const sessions = this.db.getRepository(UploadSession);
      const session = await sessions.findOneBy({ id: record.targetId });
      if (session) {
        await sessions.update(session.id, { status: UploadStatus.Queued });
        if (session.fileId) await this.db.getRepository(FileEntity).update(session.fileId, { status: FileStatus.Processing });
      }
    }
    await this.tracker.transition(record.queue, record.bullJobId, "waiting", 0, record.attempts);
    return this.detail(id);
  }

  @Post(":id/cancel")
  async cancel(@Param("id") id: string) {
    const record = await this.detail(id);
    if (!["waiting", "delayed"].includes(record.status)) throw new ConflictException("Only waiting jobs can be canceled");
    const queue = this.tracker.queue(record.queue);
    const job = await queue?.getJob(record.bullJobId);
    if (!job) throw new NotFoundException("BullMQ job is no longer available");
    if (await job.isActive()) throw new ConflictException("Active jobs cannot be canceled");
    await job.remove();
    await this.tracker.transition(record.queue, record.bullJobId, "canceled", record.progress, record.attempts);
    if (record.type === "transcode-hls" && record.targetId) await this.db.getRepository(FileEntity).update(record.targetId, { hlsStatus: HlsStatus.None });
    if (record.type === "transfer" && record.targetId) {
      const sessions = this.db.getRepository(UploadSession);
      const session = await sessions.findOneBy({ id: record.targetId });
      if (session) {
        await sessions.update(session.id, { status: UploadStatus.Failed });
        if (session.fileId) await this.db.getRepository(FileEntity).update(session.fileId, { status: FileStatus.Failed });
      }
    }
    return this.detail(id);
  }
}
