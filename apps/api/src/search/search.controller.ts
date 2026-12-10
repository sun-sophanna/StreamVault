import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Repository } from "typeorm";
import { AccessClaims, AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { User } from "../users/user.entity";
import { resolveLocale } from "../media/locale";
import { LocaleQueryDto } from "../media/media.dto";
import { SearchQueryDto, SuggestQueryDto } from "./search.dto";
import { SearchService } from "./search.service";

@ApiTags("catalog search")
@Controller("catalog")
export class SearchController {
  constructor(
    @Inject(SearchService) private readonly searchService: SearchService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  @Get("search")
  async search(
    @Query() query: SearchQueryDto,
    @Headers("accept-language") header?: string,
    @Headers("authorization") authorization?: string,
  ) {
    return this.searchService.search(
      query,
      resolveLocale(query.lang, header),
      await this.optionalUser(authorization),
    );
  }

  @Get("suggest")
  suggest(
    @Query() query: SuggestQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.searchService.suggest(
      query.q,
      resolveLocale(query.lang, header),
    );
  }

  @Get("search/history")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  history(@Req() request: AuthenticatedRequest) {
    return this.searchService.recent(request.user.id);
  }

  @Delete("search/history")
  @HttpCode(204)
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  clearHistory(@Req() request: AuthenticatedRequest) {
    return this.searchService.clearHistory(request.user.id);
  }

  @Get("search/trending")
  trending() {
    return this.searchService.trending();
  }

  @Get("genres/tree")
  genreTree(
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.searchService.genreTree(resolveLocale(query.lang, header));
  }

  private async optionalUser(
    authorization?: string,
  ): Promise<string | undefined> {
    if (!authorization?.startsWith("Bearer ")) return undefined;
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(
        authorization.slice(7),
        {
          secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
        },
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
