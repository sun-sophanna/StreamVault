import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import {
  FileSource,
  FileStatus,
  TelegramChannelKind,
} from "@streamvault/shared";
import { Brackets, In, IsNull, Repository } from "typeorm";
import { TelegramService } from "../telegram/telegram.service";
import { TelegramChannel } from "../telegram/telegram-channel.entity";
import { FileEntity } from "./file.entity";
import { FileQueryDto, UpdateFileDto } from "./files.dto";
import { Folder } from "./folder.entity";
import { TransferQueue } from "./transfer.queue";
import { UploadSession, UploadStatus } from "./upload-session.entity";
import { unlink } from "node:fs/promises";

@Injectable()
export class FilesService {
  constructor(
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
    @InjectRepository(UploadSession)
    private readonly uploads: Repository<UploadSession>,
    @InjectRepository(TelegramChannel)
    private readonly channels: Repository<TelegramChannel>,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(TransferQueue) private readonly transfers: TransferQueue,
  ) {}

  async requireFolder(id: string | null): Promise<void> {
    if (id && !(await this.folders.existsBy({ id })))
      throw new NotFoundException("Folder not found");
  }

  async list(query: FileQueryDto) {
    const builder = this.files.createQueryBuilder("file");
    if (query.folderId)
      builder.andWhere("file.folder_id = :folderId", {
        folderId: query.folderId,
      });
    else if (query.rootOnly === "true")
      builder.andWhere("file.folder_id IS NULL");
    if (query.q?.trim()) {
      builder.andWhere(
        new Brackets((where) =>
          where.where("file.name ILIKE :q ESCAPE '\\'", {
            q: `%${query.q!.trim().replace(/[\\%_]/g, "\\$&")}%`,
          }),
        ),
      );
    }
    if (query.type)
      builder.andWhere("file.mime LIKE :mime", { mime: `${query.type}/%` });
    const [field, direction] = query.sort.split(":") as [
      "createdAt" | "name" | "size",
      "asc" | "desc",
    ];
    builder
      .orderBy(`file.${field}`, direction.toUpperCase() as "ASC" | "DESC")
      .addOrderBy("file.id", "ASC");
    const [items, total] = await builder
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    };
  }

  async inbox(page: number) {
    const folders = await this.folders.findBy({
      name: "Inbox",
      parentId: IsNull(),
    });
    if (!folders.length) return { items: [], total: 0, page, pages: 0 };
    const [items, total] = await this.files.findAndCount({
      where: {
        folderId: In(folders.map((folder) => folder.id)),
        source: FileSource.Forward,
      },
      order: { createdAt: "DESC" },
      skip: (page - 1) * 50,
      take: 50,
    });
    return { items, total, page, pages: Math.ceil(total / 50) };
  }

  async get(id: string): Promise<FileEntity> {
    const file = await this.files.findOneBy({ id });
    if (!file) throw new NotFoundException("File not found");
    return file;
  }

  async update(id: string, dto: UpdateFileDto): Promise<FileEntity> {
    const file = await this.get(id);
    if (dto.name !== undefined) file.name = this.validName(dto.name);
    if (dto.folderId !== undefined) {
      await this.requireFolder(dto.folderId);
      file.folderId = dto.folderId;
    }
    const saved = await this.files.save(file);
    if (dto.folderId !== undefined) {
      await this.uploads.update({ fileId: id }, { folderId: dto.folderId });
    }
    return saved;
  }

  async bulkMove(
    ids: string[],
    folderId: string | null,
  ): Promise<{ moved: number }> {
    await this.requireFolder(folderId);
    const count = await this.files.countBy({ id: In(ids) });
    if (count !== ids.length)
      throw new NotFoundException("One or more files were not found");
    await this.files.update(ids, { folderId });
    await this.uploads.update({ fileId: In(ids) }, { folderId });
    return { moved: ids.length };
  }

  async delete(id: string): Promise<void> {
    const file = await this.get(id);
    const session = await this.uploads.findOneBy({ fileId: id });
    if (
      file.status === FileStatus.Uploading ||
      file.status === FileStatus.Processing
    ) {
      if (!session) throw new ConflictException("Active upload has no session");
      await this.transfers.cancel(session.id);
      await this.uploads.update(session.id, { status: UploadStatus.Failed });
    }
    if (file.channelId && file.telegramMessageId !== null) {
      const channel = await this.channels.findOneBy({ id: file.channelId });
      if (!file.isReference && channel?.kind !== TelegramChannelKind.Source) {
        await this.telegram.deleteMessage(
          file.channelId,
          file.telegramMessageId,
          file.telegramFileId,
          Number(file.size),
        );
      }
    }
    if (session) {
      await this.uploads.delete(session.id);
      await unlink(session.tempPath).catch((error: unknown) => {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        ))
          throw error;
      });
    }
    await this.files.delete(id);
  }

  async bulkDelete(ids: string[]): Promise<{ deleted: number }> {
    const count = await this.files.countBy({ id: In(ids) });
    if (count !== ids.length)
      throw new NotFoundException("One or more files were not found");
    for (const id of ids) await this.delete(id);
    return { deleted: ids.length };
  }

  private validName(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException("Name is required");
    return trimmed;
  }
}
