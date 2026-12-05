import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { TelegramChannelKind } from "@streamvault/shared";
import { Api } from "teleproto";
import { Repository } from "typeorm";
import { Folder } from "../files/folder.entity";
import { MediaIndexService } from "./media-index.service";
import { TelegramChannel } from "./telegram-channel.entity";
import { ScanImportDto } from "./telegram-import.dto";
import { mediaFromMessage } from "./telegram-media";
import { TelegramService } from "./telegram.service";

@Injectable()
export class TelegramImportService {
  constructor(
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
  ) {}

  async resolveSource(source: string): Promise<Api.Channel | Api.Chat> {
    const client = await this.telegram.getMtprotoClient();
    try {
      const entity = await this.telegram.retry(() =>
        client.getEntity(source.trim()),
      );
      if (entity instanceof Api.Channel || entity instanceof Api.Chat)
        return entity;
    } catch {
      if (/^-?\d+$/.test(source.trim())) {
        const normalized = source.trim().replace(/^-100/, "");
        const dialogs = await this.telegram.retry(() =>
          client.getDialogs({ limit: 500 }),
        );
        const found = dialogs.find(
          (dialog) =>
            (dialog.entity instanceof Api.Channel ||
              dialog.entity instanceof Api.Chat) &&
            dialog.entity.id.toString() === normalized,
        );
        if (
          found?.entity instanceof Api.Channel ||
          found?.entity instanceof Api.Chat
        )
          return found.entity;
      }
      throw new BadRequestException(
        "Source is unavailable; join it with the MTProto account first",
      );
    }
    throw new BadRequestException("Source must be a channel or group");
  }

  async ensureSource(entity: Api.Channel | Api.Chat): Promise<TelegramChannel> {
    const telegramChannelId = entity.id.toString();
    const existing = await this.channels.findOneBy({ telegramChannelId });
    if (existing) return existing;
    return this.channels.save(
      this.channels.create({
        telegramChannelId,
        accessHash:
          entity instanceof Api.Channel
            ? (entity.accessHash?.toString() ?? null)
            : null,
        title: entity.title,
        usedBytes: "0",
        isActive: true,
        kind: TelegramChannelKind.Source,
      }),
    );
  }

  async requireFolder(folderId: string | null | undefined): Promise<void> {
    if (folderId && !(await this.folders.existsBy({ id: folderId })))
      throw new NotFoundException("Folder not found");
  }

  async scan(dto: ScanImportDto) {
    const client = await this.telegram.getMtprotoClient();
    const source = await this.resolveSource(dto.source);
    const items = [];
    let cursor: number | null = null;
    let scanned = 0;
    for await (const message of client.iterMessages(source, {
      offsetId: dto.cursor ?? 0,
      limit: Math.min(dto.limit * 5, 500),
    })) {
      if (!(message instanceof Api.Message)) continue;
      cursor = message.id;
      scanned++;
      const media = mediaFromMessage(message);
      if (
        !media ||
        (dto.type && media.type !== dto.type) ||
        (dto.minSize !== undefined && media.size < dto.minSize)
      )
        continue;
      const date = new Date(message.date * 1000);
      if (dto.fromDate && date < new Date(dto.fromDate)) continue;
      if (dto.toDate && date > new Date(dto.toDate)) continue;
      items.push({
        messageId: message.id,
        ...media,
        date: date.toISOString(),
        alreadyImported: await this.index.alreadyImported(media.uniqueId),
      });
      if (items.length >= dto.limit) break;
    }
    return {
      source: { id: source.id.toString(), title: source.title },
      items,
      nextCursor: scanned ? cursor : null,
    };
  }
}
