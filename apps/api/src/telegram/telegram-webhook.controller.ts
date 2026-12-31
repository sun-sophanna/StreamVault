import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Post,
} from "@nestjs/common";
import { ApiExcludeEndpoint } from "@nestjs/swagger";
import { Bot } from "grammy";
import { TelegramBotService } from "./telegram-bot.service";

@Controller("telegram")
export class TelegramWebhookController {
  constructor(
    @Inject(TelegramBotService) private readonly bot: TelegramBotService,
  ) {}

  @Post("webhook")
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async receive(
    @Body() update: Parameters<Bot["handleUpdate"]>[0],
    @Headers("x-telegram-bot-api-secret-token") secret: string | undefined,
  ): Promise<{ ok: true }> {
    await this.bot.handleWebhook(update, secret);
    return { ok: true };
  }
}
