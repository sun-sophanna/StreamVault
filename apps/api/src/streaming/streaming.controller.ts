import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { ApiBearerAuth, ApiHeader, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { FileStatus, HlsStatus, UserRole } from "@streamvault/shared";
import type { IncomingMessage, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { DataSource, Repository } from "typeorm";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthenticatedRequest } from "../auth/auth.types";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { FileEntity } from "../files/file.entity";
import { User } from "../users/user.entity";
import { hlsMasterPath } from "../jobs/hls-plan";
import { subtitleToVtt } from "./subtitle-vtt";
import { TelegramService } from "../telegram/telegram.service";
import { RangeCacheService } from "./range-cache.service";
import { parseByteRange } from "./range";

interface StreamClaims {
  sub?: string;
  type: "stream" | "timeline-clip" | "album-clip";
  fileId: string;
}

@ApiTags("stream")
@Controller("stream")
export class StreamingController {
  constructor(
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(RangeCacheService) private readonly cache: RangeCacheService,
    @Inject(DataSource) private readonly db: DataSource,
  ) {}

  @Post(":fileId/token")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin, UserRole.Editor, UserRole.Viewer)
  @ApiBearerAuth()
  async token(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const file = await this.readyFile(fileId);
    const token = await this.jwt.signAsync(
      { sub: request.user.id, type: "stream", fileId } satisfies StreamClaims,
      {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        expiresIn: 600,
      },
    );
    return {
      token,
      expiresIn: 600,
      url: `/stream/${fileId}?token=${encodeURIComponent(token)}`,
      ...(file.hlsStatus === HlsStatus.Ready
        ? {
            hlsUrl: hlsMasterPath(token, fileId),
          }
        : {}),
      ...(/\.(?:srt|vtt)$/i.test(file.name)
        ? { vttUrl: `/stream/${fileId}/captions.vtt?token=${encodeURIComponent(token)}` }
        : {}),
    };
  }

  @Get(":fileId/captions.vtt")
  @SkipThrottle()
  async captions(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Query("token") token: string | undefined,
    @Res() response: ServerResponse,
  ): Promise<void> {
    const file = await this.authorizedFile(fileId, token);
    if (!/\.(?:srt|vtt)$/i.test(file.name) || Number(file.size) > 2 * 1024 * 1024)
      throw new BadRequestException("Unsupported subtitle file");
    const chunks: Buffer[] = [];
    const source = await this.telegram.downloadRange(
      file.channelId!, file.telegramMessageId!, 0, Number(file.size) - 1,
      file.telegramFileId, Number(file.size),
    );
    for await (const chunk of source) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    let vtt: string;
    try { vtt = subtitleToVtt(Buffer.concat(chunks).toString("utf8")); }
    catch { throw new BadRequestException("Invalid subtitle file"); }
    response.setHeader("Content-Type", "text/vtt; charset=utf-8");
    response.setHeader("Cache-Control", "private, no-store");
    response.end(vtt);
  }

  @Get(":fileId")
  @SkipThrottle()
  @ApiHeader({ name: "Range", required: false })
  async stream(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Query("token") token: string | undefined,
    @Headers("range") rangeHeader: string | undefined,
    @Req() request: IncomingMessage,
    @Res() response: ServerResponse,
  ): Promise<void> {
    const file = await this.authorizedFile(fileId, token);
    const size = Number(file.size);
    const range = parseByteRange(rangeHeader, size);
    response.setHeader("Accept-Ranges", "bytes");
    if (!range) {
      response.statusCode = 416;
      response.setHeader("Content-Range", `bytes */${size}`);
      response.setHeader("Content-Length", "0");
      response.end();
      return;
    }
    response.statusCode = range.partial ? 206 : 200;
    response.setHeader("Content-Type", file.mime);
    response.setHeader("Content-Length", String(range.end - range.start + 1));
    if (range.partial)
      response.setHeader(
        "Content-Range",
        `bytes ${range.start}-${range.end}/${size}`,
      );
    const abort = new AbortController();
    const onClose = () => {
      if (!response.writableFinished) abort.abort();
    };
    request.on("aborted", onClose);
    response.on("close", onClose);
    try {
      const source = await this.cache.read(
        `${file.id}:${file.channelId}:${file.telegramMessageId}:${range.start}:${range.end}`,
        range.end - range.start + 1,
        () =>
          this.telegram.downloadRange(
            file.channelId!,
            file.telegramMessageId!,
            range.start,
            range.end,
            file.telegramFileId,
            size,
          ),
        abort.signal,
      );
      if (abort.signal.aborted) {
        source.destroy();
        return;
      }
      await pipeline(source, response, { signal: abort.signal });
    } catch (error) {
      if (!abort.signal.aborted) throw error;
    } finally {
      request.off("aborted", onClose);
      response.off("close", onClose);
    }
  }

  private async authorizedFile(fileId: string, token?: string): Promise<FileEntity> {
    if (!token) throw new UnauthorizedException("Missing stream token");
    let claims: StreamClaims;
    try {
      claims = await this.jwt.verifyAsync<StreamClaims>(token, {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Invalid stream token");
    }
    if (!["stream", "timeline-clip", "album-clip"].includes(claims.type) || claims.fileId !== fileId)
      throw new UnauthorizedException("Invalid stream token");
    if (claims.type === "album-clip") {
      const linked = await this.db.query(`SELECT 1 FROM album_items item JOIN albums album ON album.id=item.album_id
        JOIN album_models model ON model.id=album.model_id
        WHERE item.file_id=$1 AND item.kind='video' AND item.deleted_at IS NULL
        AND album.status='published' AND album.published_at<=now() AND album.deleted_at IS NULL
        AND model.status='published' AND model.deleted_at IS NULL LIMIT 1`, [fileId]) as unknown[];
      if (!linked.length) throw new UnauthorizedException("Album video access revoked");
      return this.readyFile(fileId);
    }
    if (claims.type === "timeline-clip") {
      const linked = await this.db.query(`SELECT 1 FROM media m WHERE m.is_published=true AND m.status='published' AND m.deleted_at IS NULL AND m.published_at<=now() AND
        (m.trailer_file_id=$1 OR EXISTS (SELECT 1 FROM media_images mi WHERE mi.media_id=m.id AND mi.file_id=$1 AND mi.kind='video' AND mi.deleted_at IS NULL)) LIMIT 1`, [fileId]) as unknown[];
      if (!linked.length) throw new UnauthorizedException("Clip access revoked");
      return this.readyFile(fileId);
    }
    if (!claims.sub) throw new UnauthorizedException("Invalid stream token");
    const user = await this.users.findOneBy({ id: claims.sub });
    if (
      !user ||
      ![UserRole.Admin, UserRole.Editor, UserRole.Viewer].includes(user.role)
    )
      throw new UnauthorizedException("Stream access revoked");
    return this.readyFile(fileId);
  }

  private async readyFile(id: string): Promise<FileEntity> {
    const file = await this.files.findOneBy({ id });
    if (
      !file ||
      file.status !== FileStatus.Ready ||
      !file.channelId ||
      file.telegramMessageId === null ||
      !Number.isSafeInteger(Number(file.size)) ||
      Number(file.size) <= 0
    ) {
      throw new NotFoundException("Media is not ready");
    }
    return file;
  }
}
