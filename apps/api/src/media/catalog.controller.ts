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
import { UserLocale } from "@streamvault/shared";
import { Repository } from "typeorm";
import { AccessClaims } from "../auth/auth.types";
import { User } from "../users/user.entity";
import { CatalogQueryDto, LocaleQueryDto } from "./media.dto";
import { MediaService } from "./media.service";
import { resolveLocale } from "./locale";

@ApiTags("catalog")
@Controller("catalog")
export class CatalogController {
  constructor(
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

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
  episodes(
    @Param("slug") slug: string,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.publicEpisodes(slug, resolveLocale(query.lang, header));
  }
  @Get("media/:slug")
  detail(
    @Param("slug") slug: string,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.detail(slug, resolveLocale(query.lang, header));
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
