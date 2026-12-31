import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserLocale, UserRole } from "@streamvault/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import {
  CreateMediaDto,
  EpisodeDto,
  GenreDto,
  GenreIdsDto,
  GenreTranslationDto,
  PublishDto,
  SeasonDto,
  SubtitleDto,
  TranslationDto,
  UpdateEpisodeDto,
  UpdateMediaDto,
  UpdateGenreDto,
} from "./media.dto";
import { MediaService } from "./media.service";
import { RichMediaService } from "./rich-media.service";
import { AuditInterceptor } from "../audit/audit.interceptor";

@ApiTags("admin catalog")
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Controller("admin/catalog")
export class AdminMediaController {
  constructor(
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(RichMediaService) private readonly rich: RichMediaService,
  ) {}

  @Get("media") listMedia() {
    return this.media.adminList();
  }
  @Post("media") createMedia(@Body() dto: CreateMediaDto) {
    return this.media.createMedia(dto);
  }
  @Get("media/:id") async getMedia(@Param("id", ParseUUIDPipe) id: string) {
    const detail = await this.media.adminDetail(id);
    const [gallery, tags, people] = await Promise.all([
      this.rich.gallery("media", id, UserLocale.English, true),
      this.rich.tagsForMedia(id, UserLocale.English),
      this.rich.creditsForMedia(id, UserLocale.English),
    ]);
    return { ...detail, gallery, tags, people };
  }
  @Patch("media/:id") updateMedia(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateMediaDto,
  ) {
    return this.media.updateMedia(id, dto);
  }
  @Delete("media/:id") @HttpCode(204) deleteMedia(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.deleteMedia(id);
  }
  @Put("media/:id/publish") publish(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PublishDto,
  ) {
    return this.media.publish(id, dto.isPublished);
  }
  @Put("media/:id/genres") setGenres(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: GenreIdsDto,
  ) {
    return this.media.setGenres(id, dto.genreIds);
  }
  @Put("media/:id/translations/:locale") setTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: TranslationDto,
  ) {
    return this.media.setMediaTranslation(
      id,
      locale,
      dto.title,
      dto.description,
    );
  }
  @Delete("media/:id/translations/:locale") @HttpCode(204) deleteTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
  ) {
    return this.media.deleteMediaTranslation(id, locale);
  }

  @Get("genres") listGenres() {
    return this.media.adminGenres();
  }
  @Get("genres/:id") getGenre(@Param("id", ParseUUIDPipe) id: string) {
    return this.media.adminGenre(id);
  }
  @Post("genres") createGenre(@Body() dto: GenreDto) {
    return this.media.createGenre(dto);
  }
  @Patch("genres/:id") updateGenre(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateGenreDto,
  ) {
    return this.media.updateGenre(id, dto);
  }
  @Delete("genres/:id") @HttpCode(204) deleteGenre(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.deleteGenre(id);
  }
  @Put("genres/:id/translations/:locale") setGenreTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: GenreTranslationDto,
  ) {
    return this.media.setGenreTranslation(id, locale, dto.name);
  }
  @Delete("genres/:id/translations/:locale")
  @HttpCode(204)
  deleteGenreTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
  ) {
    return this.media.deleteGenreTranslation(id, locale);
  }

  @Get("media/:id/seasons") seasons(@Param("id", ParseUUIDPipe) id: string) {
    return this.media.adminSeasons(id);
  }
  @Post("media/:id/seasons") createSeason(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SeasonDto,
  ) {
    return this.media.createSeason(id, dto.number);
  }
  @Patch("seasons/:id") updateSeason(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SeasonDto,
  ) {
    return this.media.updateSeason(id, dto.number);
  }
  @Delete("seasons/:id") @HttpCode(204) deleteSeason(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.deleteSeason(id);
  }
  @Get("seasons/:id/episodes") episodes(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.adminEpisodes(id);
  }
  @Post("seasons/:id/episodes") createEpisode(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: EpisodeDto,
  ) {
    return this.media.createEpisode(id, dto);
  }
  @Get("episodes/:id") async getEpisode(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const episode = await this.media.adminEpisode(id);
    return {
      ...episode,
      gallery: await this.rich.gallery("episode", id, UserLocale.English, true),
    };
  }
  @Patch("episodes/:id") updateEpisode(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateEpisodeDto,
  ) {
    return this.media.updateEpisode(id, dto);
  }
  @Delete("episodes/:id") @HttpCode(204) deleteEpisode(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.deleteEpisode(id);
  }
  @Put("episodes/:id/translations/:locale") setEpisodeTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: TranslationDto,
  ) {
    return this.media.setEpisodeTranslation(
      id,
      locale,
      dto.title,
      dto.description,
    );
  }
  @Delete("episodes/:id/translations/:locale")
  @HttpCode(204)
  deleteEpisodeTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
  ) {
    return this.media.deleteEpisodeTranslation(id, locale);
  }

  @Get("subtitles") listSubtitles() {
    return this.media.adminSubtitles();
  }
  @Get("subtitles/:id") getSubtitle(@Param("id", ParseUUIDPipe) id: string) {
    return this.media.adminSubtitle(id);
  }
  @Post("subtitles") createSubtitle(@Body() dto: SubtitleDto) {
    return this.media.createSubtitle(dto);
  }
  @Put("subtitles/:id") updateSubtitle(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SubtitleDto,
  ) {
    return this.media.updateSubtitle(id, dto);
  }
  @Delete("subtitles/:id") @HttpCode(204) deleteSubtitle(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.media.deleteSubtitle(id);
  }
}
