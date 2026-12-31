import { Controller, Get, Headers, Inject, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserLocale } from "@streamvault/shared";
import { Type } from "class-transformer";
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { resolveLocale } from "../media/locale";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AlbumsPublicService } from "./albums.public.service";

class AlbumsQueryDto {
  @IsOptional() @IsEnum(UserLocale) lang?: UserLocale;
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit?: number;
  @IsOptional() @IsString() @MaxLength(160) category?: string;
  @IsOptional() @IsString() @MaxLength(160) model?: string;
}
class AlbumItemsQueryDto {
  @IsOptional() @IsEnum(UserLocale) lang?: UserLocale;
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit?: number;
  @IsOptional() @IsIn(["image", "video"]) type?: "image" | "video";
}
class AlbumsLocaleDto {
  @IsOptional() @IsEnum(UserLocale) lang?: UserLocale;
}
class ModelItemsQueryDto {
  @IsOptional() @IsEnum(UserLocale) lang?: UserLocale;
  @IsIn(["image", "video"]) type!: "image" | "video";
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit?: number;
}
class ModelsPageQueryDto extends AlbumsLocaleDto {
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) limit?: number;
  @IsOptional() @IsString() @MaxLength(160) q?: string;
  @IsOptional() @IsString() @MaxLength(160) category?: string;
}

@ApiTags("albums")
@Controller("albums")
export class AlbumsPublicController {
  constructor(
    @Inject(AlbumsPublicService) private readonly albums: AlbumsPublicService,
  ) {}

  @Get("categories")
  categories(
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.categories(resolveLocale(query.lang, header));
  }
  @Get("home")
  home(
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.home(resolveLocale(query.lang, header));
  }
  @Get("categories/:slug")
  category(
    @Param("slug") slug: string,
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.category(slug, resolveLocale(query.lang, header));
  }
  @Get()
  page(
    @Query() query: AlbumsQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.page({
      ...query,
      limit: query.limit ?? 10,
      lang: resolveLocale(query.lang, header),
    });
  }
  @Get(":slug/items")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  items(
    @Param("slug") slug: string,
    @Query() query: AlbumItemsQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.items(slug, {
      ...query,
      limit: query.limit ?? 30,
      lang: resolveLocale(query.lang, header),
    });
  }
  @Get(":slug")
  detail(
    @Param("slug") slug: string,
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.detail(slug, resolveLocale(query.lang, header));
  }
}

@ApiTags("models")
@Controller("models")
export class ModelsPublicController {
  constructor(
    @Inject(AlbumsPublicService) private readonly albums: AlbumsPublicService,
  ) {}
  @Get("page")
  page(
    @Query() query: ModelsPageQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.modelsPage({
      ...query,
      limit: query.limit ?? 24,
      lang: resolveLocale(query.lang, header),
    });
  }
  @Get(":slug/items")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  items(
    @Param("slug") slug: string,
    @Query() query: ModelItemsQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.modelItems(slug, {
      ...query,
      limit: query.limit ?? 30,
      lang: resolveLocale(query.lang, header),
    });
  }
  @Get()
  list(
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.models(resolveLocale(query.lang, header));
  }
  @Get(":slug")
  detail(
    @Param("slug") slug: string,
    @Query() query: AlbumsLocaleDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.albums.model(slug, resolveLocale(query.lang, header));
  }
}
