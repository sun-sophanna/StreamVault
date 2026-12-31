import {
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Query,
  BadRequestException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { ApiTags } from "@nestjs/swagger";
import { MediaType, UserLocale } from "@streamvault/shared";
import { Type } from "class-transformer";
import { IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from "class-validator";
import { Repository } from "typeorm";
import { AccessClaims } from "../auth/auth.types";
import { User } from "../users/user.entity";
import { CatalogQueryDto, LocaleQueryDto } from "./media.dto";
import { MediaService } from "./media.service";
import { RichMediaService } from "./rich-media.service";
import { resolveLocale } from "./locale";
import { TimelineService } from "./timeline.service";

class TimelineQueryDto extends LocaleQueryDto {
  @IsOptional() @IsString() cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit?: number;
  @IsOptional() @IsEnum(MediaType) type?: MediaType;
  @IsOptional() @IsUUID() genreId?: string;
  @IsOptional() @IsUUID() subgenreId?: string;
  @IsOptional() @IsUUID() collectionId?: string;
  @IsOptional() @IsIn(["true"]) latest?: string;
}

@ApiTags("catalog")
@Controller("catalog")
export class CatalogController {
  constructor(
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(RichMediaService) private readonly rich: RichMediaService,
    @Inject(TimelineService) private readonly timeline: TimelineService,
  ) {}

  @Get("timeline/categories")
  categories(@Query() query: LocaleQueryDto, @Headers("accept-language") header?: string) {
    return this.timeline.categories(resolveLocale(query.lang, header));
  }

  @Get("timeline")
  timelinePage(@Query() query: TimelineQueryDto, @Headers("accept-language") header?: string) {
    return this.timeline.page({ ...query, latest: query.latest === "true", limit: query.limit ?? 10, lang: resolveLocale(query.lang, header) });
  }

  @Get("home")
  async home(
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
    @Headers("authorization") authorization?: string,
  ) {
    return this.media.home(
      resolveLocale(query.lang, header),
      await this.optionalUser(authorization),
    );
  }
  @Get("media")
  list(
    @Query() query: CatalogQueryDto,
    @Query("lang") lang?: UserLocale,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.catalog(query, resolveLocale(lang, header));
  }
  @Get("collection")
  collection(
    @Query("ids") rawIds: string,
    @Query("lang") lang?: UserLocale,
    @Headers("accept-language") header?: string,
  ) {
    const ids = rawIds?.split(",").filter(Boolean) ?? [];
    if (
      ids.length > 30 ||
      ids.some(
        (id) =>
          !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
            id,
          ),
      )
    )
      throw new BadRequestException("Invalid collection media IDs");
    return this.media.collection(ids, resolveLocale(lang, header));
  }
  @Get("media/:slug/episodes")
  async episodes(
    @Param("slug") slug: string,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    const locale = resolveLocale(query.lang, header);
    const seasons = await this.media.publicEpisodes(slug, locale);
    return Promise.all(
      seasons.map(async (season) => ({
        ...season,
        episodes: await Promise.all(
          season.episodes.map(async (episode) => ({
            ...episode,
            gallery: await this.rich.gallery("episode", episode.id, locale),
          })),
        ),
      })),
    );
  }
  @Get("media/:slug")
  async detail(
    @Param("slug") slug: string,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    const locale = resolveLocale(query.lang, header);
    const detail = await this.media.detail(slug, locale);
    const [gallery, tags, people] = await Promise.all([
      this.rich.gallery("media", detail.id, locale),
      this.rich.tagsForMedia(detail.id, locale),
      this.rich.creditsForMedia(detail.id, locale),
    ]);
    return { ...detail, gallery, tags, people };
  }
  @Get("collections")
  collections(
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.rich.listCollections(resolveLocale(query.lang, header));
  }
  @Get("collections/:slug")
  collectionBySlug(
    @Param("slug") slug: string,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.rich.collectionBySlug(slug, resolveLocale(query.lang, header));
  }
  @Get("tags")
  tags(
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.rich.listTags(resolveLocale(query.lang, header));
  }
  @Get("genres")
  genres(
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.listGenres(resolveLocale(query.lang, header));
  }

  private async optionalUser(
    authorization?: string,
  ): Promise<string | undefined> {
    if (!authorization?.startsWith("Bearer ")) return undefined;
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(
        authorization.slice(7),
        { secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET") },
      );
      if (claims.type !== "access") return undefined;
      return (await this.users.existsBy({ id: claims.sub }))
        ? claims.sub
        : undefined;
    } catch {
      return undefined;
    }
  }
}
