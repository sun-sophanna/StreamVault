import {
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Res,
} from "@nestjs/common";
import { ApiProduces, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { FileStatus } from "@streamvault/shared";
import type { ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { FilesService } from "./files.service";
import { TelegramService } from "../telegram/telegram.service";

interface MediaResponse extends ServerResponse {
  status(code: number): this;
  send(body: Buffer): this;
}

@ApiTags("media")
@Controller("files")
@SkipThrottle()
export class FileMediaController {
  constructor(
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(TelegramService) private readonly telegram: TelegramService,
  ) {}

  async stream(
    @Param("id", ParseUUIDPipe) id: string,
    @Headers("range") range: string | undefined,
    @Res() response: MediaResponse,
  ): Promise<void> {
    const file = await this.files.get(id);
    if (
      file.status !== FileStatus.Ready ||
      !file.channelId ||
      file.telegramMessageId === null
    ) {
      throw new NotFoundException("Media is not ready");
    }
    const size = Number(file.size);
    if (!Number.isSafeInteger(size) || size <= 0)
      throw new NotFoundException("Media size is unavailable");
    let start = 0;
    let end = size - 1;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!match) {
        response
          .status(416)
          .setHeader("Content-Range", `bytes */${size}`)
          .end();
        return;
      }
      start = Number(match[1]);
      end = match[2] ? Number(match[2]) : size - 1;
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start > end ||
        end >= size
      ) {
        response
          .status(416)
          .setHeader("Content-Range", `bytes */${size}`)
          .end();
        return;
      }
    }
    const stream = await this.telegram.downloadRange(
      file.channelId,
      file.telegramMessageId,
      start,
      end,
      file.telegramFileId,
      size,
    );
    response.status(range ? 206 : 200);
    response.setHeader("Accept-Ranges", "bytes");
    response.setHeader("Content-Type", file.mime);
    response.setHeader("Content-Length", String(end - start + 1));
    if (range)
      response.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    await pipeline(stream, response);
  }

  @Get(":id/image")
  @ApiProduces("image/jpeg", "image/png", "image/webp")
  async image(
    @Param("id", ParseUUIDPipe) id: string,
    @Res() response: MediaResponse,
  ): Promise<void> {
    const file = await this.files.get(id);
    if (!file.mime.startsWith("image/"))
      throw new NotFoundException("Image not found");
    await this.stream(id, undefined, response);
  }

  @Get(":id/thumbnail")
  @ApiProduces("image/jpeg")
  async thumbnail(
    @Param("id", ParseUUIDPipe) id: string,
    @Res() response: MediaResponse,
  ): Promise<void> {
    const file = await this.files.get(id);
    if (file.thumbnailFileId) {
      const thumbnail = await this.files.get(file.thumbnailFileId);
      if (!thumbnail.channelId || thumbnail.telegramMessageId === null)
        throw new NotFoundException("Thumbnail is unavailable");
      const size = Number(thumbnail.size);
      const stream = await this.telegram.downloadRange(
        thumbnail.channelId,
        thumbnail.telegramMessageId,
        0,
        size - 1,
        thumbnail.telegramFileId,
        size,
      );
      response.setHeader("Content-Type", thumbnail.mime);
      response.setHeader("Content-Length", String(size));
      await pipeline(stream, response);
      return;
    }
    if (
      file.status !== FileStatus.Ready ||
      !file.channelId ||
      file.telegramMessageId === null
    ) {
      throw new NotFoundException("Media is not ready");
    }
    const image = await this.telegram.downloadThumbnail(
      file.channelId,
      file.telegramMessageId,
    );
    if (!image)
      throw new NotFoundException("Telegram thumbnail is unavailable");
    response.setHeader("Content-Type", "image/jpeg");
    response.setHeader("Content-Length", String(image.length));
    response.send(image);
  }
}
