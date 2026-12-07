import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  Headers,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { LocaleQueryDto, ProgressDto } from "./media.dto";
import { MediaService } from "./media.service";
import { resolveLocale } from "./locale";

@ApiTags("watch")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class WatchController {
  constructor(@Inject(MediaService) private readonly media: MediaService) {}
  @Get("favorites")
  favorites(
    @Req() req: AuthenticatedRequest,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.favoritesList(
      req.user.id,
      resolveLocale(query.lang, header),
    );
  }
  @Post("favorites/:mediaId/toggle")
  toggle(
    @Param("mediaId", ParseUUIDPipe) mediaId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.media.toggleFavorite(req.user.id, mediaId);
  }
  @Put("watch/progress")
  progress(@Body() dto: ProgressDto, @Req() req: AuthenticatedRequest) {
    return this.media.saveProgress(req.user.id, dto);
  }
  @Get("watch/continue")
  continue(
    @Req() req: AuthenticatedRequest,
    @Query() query: LocaleQueryDto,
    @Headers("accept-language") header?: string,
  ) {
    return this.media.continueWatching(
      req.user.id,
      resolveLocale(query.lang, header),
    );
  }
}
