import { Controller, Get, Headers, Inject, NotFoundException, Param, ParseIntPipe, Query, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { ServerResponse } from "node:http";
import { TelegramBrowserService } from "./telegram-browser.service";

@ApiTags("telegram browser images")
@Controller("telegram/browser")
export class TelegramBrowserImageController {
  constructor(@Inject(TelegramBrowserService) private readonly browser: TelegramBrowserService) {}

  @Get("chats/:chatId/avatar")
  async avatar(@Param("chatId") chatId: string, @Query("token") token: string, @Headers("if-none-match") etag: string | undefined,
    @Res() response: ServerResponse) { await this.serve("avatar", chatId, undefined, token, etag, response); }

  @Get("media/:chatId/:messageId/thumb")
  async thumb(@Param("chatId") chatId: string, @Param("messageId", ParseIntPipe) messageId: number, @Query("token") token: string,
    @Headers("if-none-match") etag: string | undefined, @Res() response: ServerResponse) {
    await this.serve("thumb", chatId, messageId, token, etag, response);
  }

  @Get("media/:chatId/:messageId/preview")
  async preview(@Param("chatId") chatId: string, @Param("messageId", ParseIntPipe) messageId: number, @Query("token") token: string,
    @Headers("if-none-match") etag: string | undefined, @Res() response: ServerResponse) {
    await this.serve("preview", chatId, messageId, token, etag, response);
  }

  @Get("media/:chatId/:messageId/stream")
  async stream(
    @Param("chatId") chatId: string,
    @Param("messageId", ParseIntPipe) messageId: number,
    @Query("token") token: string,
    @Headers("range") range: string | undefined,
    @Res() response: ServerResponse,
  ) {
    await this.browser.stream(chatId, messageId, token, range, response);
  }

  private async serve(kind: "avatar" | "thumb" | "preview", chatId: string, messageId: number | undefined, token: string, etag: string | undefined, response: ServerResponse) {
    if (!token) throw new NotFoundException("Image link missing");
    const image = await this.browser.image(kind, chatId, messageId, token);
    response.setHeader("ETag", image.etag);
    response.setHeader("Cache-Control", "private, max-age=86400");
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (etag === image.etag) { response.statusCode = 304; response.end(); return; }
    response.setHeader("Content-Type", image.mime);
    response.end(image.bytes);
  }
}
