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
import { AuditInterceptor } from "../audit/audit.interceptor";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import {
  CaptionDto,
  CollectionDto,
  CollectionTranslationDto,
  CreditsDto,
  GenreTranslationDto,
  MediaImageDto,
  OrderedIdsDto,
  PersonDto,
  TagDto,
  UpdateCollectionDto,
} from "./media.dto";
import { RichMediaService } from "./rich-media.service";

@ApiTags("admin catalog")
@ApiBearerAuth()
@Roles(UserRole.Admin, UserRole.Editor)
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
@Controller("admin/catalog")
export class AdminRichMediaController {
  constructor(
    @Inject(RichMediaService) private readonly rich: RichMediaService,
  ) {}

  @Get("tags") tags() {
    return this.rich.listTags(UserLocale.English, true);
  }
  @Post("tags") createTag(@Body() dto: TagDto) {
    return this.rich.createTag(dto);
  }
  @Patch("tags/:id") updateTag(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: TagDto,
  ) {
    return this.rich.updateTag(id, dto);
  }
  @Delete("tags/:id") @HttpCode(204) deleteTag(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.deleteTag(id);
  }
  @Put("tags/:id/translations/:locale") tagTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: GenreTranslationDto,
  ) {
    return this.rich.setTagTranslation(id, locale, dto.name);
  }
  @Put("media/:id/tags") mediaTags(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OrderedIdsDto,
  ) {
    return this.rich.setMediaTags(id, dto.ids);
  }

  @Get("people") people() {
    return this.rich.listPeople(UserLocale.English, true);
  }
  @Post("people") createPerson(@Body() dto: PersonDto) {
    return this.rich.createPerson(dto);
  }
  @Patch("people/:id") updatePerson(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PersonDto,
  ) {
    return this.rich.updatePerson(id, dto);
  }
  @Delete("people/:id") @HttpCode(204) deletePerson(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.deletePerson(id);
  }
  @Put("people/:id/translations/:locale") personTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: GenreTranslationDto,
  ) {
    return this.rich.setPersonTranslation(id, locale, dto.name);
  }
  @Put("media/:id/credits") credits(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CreditsDto,
  ) {
    return this.rich.setCredits(id, dto.credits);
  }

  @Get("media/:id/images") mediaImages(@Param("id", ParseUUIDPipe) id: string) {
    return this.rich.gallery("media", id, UserLocale.English, true);
  }
  @Post("media/:id/images") addMediaImage(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MediaImageDto,
  ) {
    return this.rich.addImage("media", id, dto);
  }
  @Put("media/:id/images/order") orderMediaImages(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OrderedIdsDto,
  ) {
    return this.rich.reorderGallery("media", id, dto.ids);
  }
  @Patch("media/:id/images/reorder") reorderMediaImages(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OrderedIdsDto,
  ) {
    return this.rich.reorderGallery("media", id, dto.ids);
  }
  @Get("episodes/:id/images") episodeImages(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.gallery("episode", id, UserLocale.English, true);
  }
  @Post("episodes/:id/images") addEpisodeImage(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MediaImageDto,
  ) {
    return this.rich.addImage("episode", id, dto);
  }
  @Put("episodes/:id/images/order") orderEpisodeImages(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OrderedIdsDto,
  ) {
    return this.rich.reorderGallery("episode", id, dto.ids);
  }
  @Put("images/:id/captions/:locale") caption(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: CaptionDto,
  ) {
    return this.rich.setCaption(id, locale, dto);
  }
  @Delete("images/:id") @HttpCode(204) deleteImage(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.deleteImage(id);
  }
  @Post("images/:id/restore") restoreImage(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.restoreImage(id);
  }

  @Get("collections") collections() {
    return this.rich.listCollections(UserLocale.English, true);
  }
  @Post("collections") createCollection(@Body() dto: CollectionDto) {
    return this.rich.createCollection(dto);
  }
  @Get("collections/:id") collection(@Param("id", ParseUUIDPipe) id: string) {
    return this.rich.collectionDetail(id, UserLocale.English, true);
  }
  @Patch("collections/:id") updateCollection(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateCollectionDto,
  ) {
    return this.rich.updateCollection(id, dto);
  }
  @Delete("collections/:id") @HttpCode(204) deleteCollection(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.rich.deleteCollection(id);
  }
  @Put("collections/:id/translations/:locale") collectionTranslation(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("locale", new ParseEnumPipe(UserLocale)) locale: UserLocale,
    @Body() dto: CollectionTranslationDto,
  ) {
    return this.rich.setCollectionTranslation(id, locale, dto);
  }
  @Put("collections/:id/media") collectionMedia(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OrderedIdsDto,
  ) {
    return this.rich.setCollectionMedia(id, dto.ids);
  }
}
