import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { FileStatus, HlsStatus, UserRole } from "@streamvault/shared";
import type { ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { Repository } from "typeorm";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { FileEntity } from "../files/file.entity";
import { HlsJobsService } from "../jobs/hls-jobs.service";
import { HlsStorageService } from "../jobs/hls-storage.service";
import type { HlsAsset } from "../jobs/hls-storage.service";
import { signHlsPlaylist } from "../jobs/hls-plan";
import { User } from "../users/user.entity";

interface StreamClaims {
  sub: string;
  type: "stream";
  fileId: string;
}

@ApiTags("hls")
@Controller("hls")
@SkipThrottle()
export class HlsController {
  constructor(
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(HlsStorageService) private readonly storage: HlsStorageService,
  ) {}

  @Get(":fileId/master.m3u8")
  master(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Query("token") token: string | undefined,
    @Res() response: ServerResponse,
  ): Promise<void> {
    return this.playlist(fileId, "master.m3u8", token, response);
  }

  @Get(":fileId/:variant/index.m3u8")
  variant(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Param("variant") variant: string,
    @Query("token") token: string | undefined,
    @Res() response: ServerResponse,
  ): Promise<void> {
    this.assertVariant(variant);
    return this.playlist(fileId, `${variant}/index.m3u8`, token, response);
  }

  @Get(":fileId/:variant/:segment")
  async segment(
    @Param("fileId", ParseUUIDPipe) fileId: string,
    @Param("variant") variant: string,
    @Param("segment") segment: string,
    @Query("token") token: string | undefined,
    @Res() response: ServerResponse,
  ): Promise<void> {
    this.assertVariant(variant);
    if (!/^segment_\d{5,}\.ts$/.test(segment))
      throw new NotFoundException("HLS segment not found");
    await this.authorize(fileId, token);
    const asset = `${variant}/${segment}`;
    response.setHeader("Content-Type", "video/mp2t");
    response.setHeader("Cache-Control", "private, max-age=300");
    const internal = this.config.get<boolean>("HLS_USE_X_ACCEL")
      ? this.storage.internalPath(fileId, asset)
      : null;
    if (internal) {
      response.setHeader("X-Accel-Redirect", internal);
      response.end();
      return;
    }
    const file = await this.readAsset(fileId, asset);
    if (file.length > 0)
      response.setHeader("Content-Length", String(file.length));
    await pipeline(file.stream, response);
  }

  private async playlist(
    fileId: string,
    asset: string,
    token: string | undefined,
    response: ServerResponse,
  ): Promise<void> {
    await this.authorize(fileId, token);
    let text = "";
    const file = await this.readAsset(fileId, asset);
    for await (const chunk of file.stream) {
      text += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      if (text.length > 1024 * 1024)
        throw new NotFoundException("HLS playlist is too large");
    }
    let signed: string;
    try {
      signed = signHlsPlaylist(
        text,
        token!,
        asset === "master.m3u8" ? "master" : "variant",
      );
    } catch {
      throw new NotFoundException("Invalid HLS playlist asset");
    }
    response.setHeader("Content-Type", "application/vnd.apple.mpegurl");
    response.setHeader("Cache-Control", "private, no-store");
    response.end(signed);
  }

  private assertVariant(value: string): void {
    if (!/^(480|720|1080)p$/.test(value))
      throw new NotFoundException("HLS rendition not found");
  }

  private async readAsset(fileId: string, asset: string): Promise<HlsAsset> {
    try {
      return await this.storage.read(fileId, asset);
    } catch (error) {
      if (
        error instanceof Error &&
        (("code" in error && error.code === "ENOENT") ||
          ["NoSuchKey", "NotFound"].includes(error.name))
      )
        throw new NotFoundException("HLS asset not found");
      throw error;
    }
  }

  private async authorize(fileId: string, token?: string): Promise<void> {
    if (!token) throw new UnauthorizedException("Missing stream token");
    let claims: StreamClaims;
    try {
      claims = await this.jwt.verifyAsync<StreamClaims>(token, {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
    } catch {
      throw new UnauthorizedException("Invalid stream token");
    }
    if (claims.type !== "stream" || claims.fileId !== fileId || !claims.sub)
      throw new UnauthorizedException("Invalid stream token");
    const user = await this.users.findOneBy({ id: claims.sub });
    if (
      !user ||
      ![UserRole.Admin, UserRole.Editor, UserRole.Viewer].includes(user.role)
    )
      throw new UnauthorizedException("Stream access revoked");
    const file = await this.files.findOneBy({ id: fileId });
    if (
      !file ||
      file.status !== FileStatus.Ready ||
      file.hlsStatus !== HlsStatus.Ready
    )
      throw new NotFoundException("HLS is not ready");
  }
}

@ApiTags("hls")
@Controller("admin/files")
export class HlsAdminController {
  constructor(@Inject(HlsJobsService) private readonly jobs: HlsJobsService) {}
  @Post(":fileId/hls/retry")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.Admin, UserRole.Editor)
  @ApiBearerAuth()
  retry(@Param("fileId", ParseUUIDPipe) fileId: string) {
    return this.jobs.retry(fileId);
  }
}
