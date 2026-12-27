import { Body, Controller, Get, HttpCode, Inject, Param, ParseIntPipe, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { RequirePermissions } from "../auth/require-permissions.decorator";
import { PermissionsGuard } from "../auth/permissions.guard";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthenticatedRequest } from "../auth/auth.types";
import { TelegramRateLimiter } from "../telegram/telegram-rate-limiter.service";
import { BrowserAddDto, BrowserItemsDto, BrowserMediaQueryDto, ChatsQueryDto } from "./browser.dto";
import { TelegramBrowserService } from "./telegram-browser.service";

@ApiTags("telegram browser")
@ApiBearerAuth()
@Controller("telegram/browser")
@RequirePermissions("import.run")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TelegramBrowserController {
  constructor(@Inject(TelegramBrowserService) private readonly browser: TelegramBrowserService,
    @Inject(TelegramRateLimiter) private readonly limiter: TelegramRateLimiter) {}

  private check(userId: string, action: string, limit = 60) { return this.limiter.check(`browser:${action}:${userId}`, limit); }

  @Get("folders")
  async folders(@Req() request: AuthenticatedRequest) { await this.check(request.user.id, "folders"); return this.browser.folders(); }

  @Get("folders/:folderId/chats")
  async chats(@Param("folderId") folderId: string, @Query() query: ChatsQueryDto, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "chats"); return this.browser.chats(folderId, query, request.user);
  }

  @Get("chats/:chatId/topics")
  async topics(@Param("chatId") chatId: string, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "topics"); return this.browser.topics(chatId);
  }

  @Get("chats/:chatId/media")
  async media(@Param("chatId") chatId: string, @Query() query: BrowserMediaQueryDto, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "media"); return this.browser.mediaPage(chatId, query, request.user);
  }

  @Get("jobs/:id")
  async job(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "jobs"); return this.browser.jobStatus(id, request.user.id);
  }

  @Post("media/:chatId/:messageId/playback")
  async playback(
    @Param("chatId") chatId: string,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Req() request: AuthenticatedRequest,
  ) {
    await this.check(request.user.id, "playback", 30);
    return this.browser.playback(chatId, messageId, request.user);
  }

  @Post("add")
  @HttpCode(200)
  async add(@Body() dto: BrowserAddDto, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "add", 10); return this.browser.add(dto, request.user);
  }

  @Post("links")
  @HttpCode(200)
  async links(@Body() dto: BrowserItemsDto, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "links", 30); return this.browser.links(dto.items);
  }

  @Post("create-media")
  @HttpCode(200)
  async createMedia(@Body() dto: BrowserItemsDto, @Req() request: AuthenticatedRequest) {
    await this.check(request.user.id, "create-media", 5); return this.browser.createMedia(dto.items, request.user);
  }
}
