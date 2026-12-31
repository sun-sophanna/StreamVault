import { Body, Controller, Get, Inject, NotFoundException, Param, ParseIntPipe, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { UserRole } from "@streamvault/shared";
import { IsOptional, Matches, IsUUID, IsInt, Min, Max, IsIn, IsString, MaxLength } from "class-validator";
import { Type } from "class-transformer";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { MediaPrefillService } from "./media-prefill.service";
import { TmdbMatchService } from "./tmdb-match.service";
import { VideoJobsService } from "../jobs/video-jobs.service";

class SlugCheckQuery {
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u) slug!: string;
  @IsOptional() @IsUUID() excludeId?: string;
}
class TmdbSearchQuery {
  @IsString() @MaxLength(200) title!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1888) @Max(2200) year?: number;
  @IsIn(["movie", "tv"]) type!: "movie" | "tv";
}
class TmdbDetailQuery { @IsIn(["movie", "tv"]) type!: "movie" | "tv"; }
class FramesDto { @Type(() => Number) @IsInt() @Min(1) @Max(12) count!: number; }

@Controller("admin")
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class MediaPrefillController {
  constructor(@Inject(MediaPrefillService) private readonly prefill: MediaPrefillService,
    @Inject(TmdbMatchService) private readonly tmdb: TmdbMatchService,
    @Inject(VideoJobsService) private readonly videos: VideoJobsService) {}
  @Get("files/:id/prefill") forFile(@Param("id", ParseUUIDPipe) id: string) { return this.prefill.forFile(id); }
  @Post("files/:id/frames") generateFrames(@Param("id", ParseUUIDPipe) id: string, @Body() dto: FramesDto) { return this.videos.enqueueFrames(id, dto.count); }
  @Get("files/:id/frames/:jobId") async frames(@Param("id", ParseUUIDPipe) id: string, @Param("jobId", ParseUUIDPipe) jobId: string) { const result = await this.videos.frames(id, jobId); if (!result) throw new NotFoundException("Frame job not found"); return result; }
  @Get("media/slug-check") slugCheck(@Query() query: SlugCheckQuery) { return this.prefill.slugCheck(query.slug, query.excludeId); }
  @Get("media/tmdb/config") tmdbConfig() { return { enabled: this.tmdb.enabled() }; }
  @Get("media/tmdb/search") tmdbSearch(@Query() query: TmdbSearchQuery) { return this.tmdb.search(query.title, query.year, query.type); }
  @Get("media/tmdb/:id") tmdbDetails(@Param("id", ParseIntPipe) id: number, @Query() query: TmdbDetailQuery) { return this.tmdb.details(id, query.type); }
}
