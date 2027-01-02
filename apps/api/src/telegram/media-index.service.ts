import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import {
  FileSource,
  FileStatus,
  TelegramChannelKind,
  UserRole,
} from "@streamvault/shared";
import { In, IsNull, Repository } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { Folder } from "../files/folder.entity";
import { User } from "../users/user.entity";
import { TelegramChannel } from "./telegram-channel.entity";

export interface TelegramMedia {
  fileName: string;
  size: number;
  mime: string;
  uniqueId: string;
  fileId?: string;
  durationSec?: number;
  width?: number;
  height?: number;
  caption?: string;
  type: "video" | "image";
}

@Injectable()
export class MediaIndexService {
  constructor(
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
  ) {}

  async alreadyImported(uniqueId: string): Promise<boolean> {
    return this.files.existsBy({ telegramUniqueId: uniqueId });
  }

  async importedUniqueIds(uniqueIds: string[]): Promise<Set<string>> {
    if (uniqueIds.length === 0) return new Set();
    const files = await this.files.find({
      select: { telegramUniqueId: true },
      where: { telegramUniqueId: In(uniqueIds) },
    });
    return new Set(files.flatMap((file) => file.telegramUniqueId ? [file.telegramUniqueId] : []));
  }

  async findImported(uniqueId: string): Promise<FileEntity | null> {
    return this.files.findOneBy({ telegramUniqueId: uniqueId });
  }

  async findDuplicate(
    channelId: string,
    uniqueId: string,
  ): Promise<FileEntity | null> {
    return this.files.findOneBy({ channelId, telegramUniqueId: uniqueId });
  }

  async ensureInbox(ownerId?: string): Promise<Folder> {
    let actualOwnerId = ownerId;
    if (!actualOwnerId) {
      const admin = await this.users.findOne({
        where: { role: UserRole.Admin },
        order: { createdAt: "ASC" },
      });
      if (!admin)
        throw new NotFoundException(
          "An admin account is required for the Inbox",
        );
      actualOwnerId = admin.id;
    }
    const existing = await this.folders.findOneBy({
      name: "Inbox",
      parentId: IsNull(),
      ownerId: actualOwnerId,
    });
    return (
      existing ??
      this.folders.save(
        this.folders.create({
          name: "Inbox",
          parentId: null,
          ownerId: actualOwnerId,
        }),
      )
    );
  }

  async saveMedia(args: {
    channelId: string;
    messageId: number;
    media: TelegramMedia;
    source: FileSource;
    folderId?: string | null;
    ownerId?: string;
    originalChatId?: string | null;
    originalMessageId?: number | null;
    isReference?: boolean;
    forceNewReference?: boolean;
  }): Promise<{ file: FileEntity; duplicate: boolean }> {
    const duplicate = args.forceNewReference ? null : await this.findDuplicate(
      args.channelId,
      args.media.uniqueId,
    );
    if (duplicate) return { file: duplicate, duplicate: true };
    const folderId =
      args.folderId === undefined
        ? (await this.ensureInbox(args.ownerId)).id
        : args.folderId;
    if (folderId && !(await this.folders.existsBy({ id: folderId })))
      throw new NotFoundException("Folder not found");
    const media = args.media;
    try {
      const file = await this.files.save(
        this.files.create({
          name: media.fileName,
          size: String(media.size),
          mime: media.mime,
          folderId,
          channelId: args.channelId,
          telegramMessageId: args.messageId,
          status: FileStatus.Ready,
          checksum: null,
          durationSec: media.durationSec ?? null,
          thumbnailFileId: null,
          source: args.source,
          originalChatId: args.originalChatId ?? null,
          originalMessageId: args.originalMessageId ?? null,
          // Topic copies must retain their own message coordinates. Telegram
          // often reuses the same document ID across General and album topics.
          telegramUniqueId: args.forceNewReference ? null : media.uniqueId,
          telegramFileId: media.fileId ?? null,
          isReference: args.isReference ?? false,
          caption: media.caption ?? null,
          width: media.width ?? null,
          height: media.height ?? null,
          metadata: media.type === "video" ? {
            source: "telegram", fileName: media.fileName, size: media.size,
            durationSec: media.durationSec, width: media.width, height: media.height,
            caption: media.caption,
          } : {},
        }),
      );
      if (!args.isReference && media.size > 0) {
        await this.channels.increment(
          { id: args.channelId, kind: TelegramChannelKind.Storage },
          "usedBytes",
          media.size,
        );
      }
      return { file, duplicate: false };
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        const raced = await this.findDuplicate(args.channelId, media.uniqueId);
        if (raced) return { file: raced, duplicate: true };
      }
      throw error;
    }
  }
}
