import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import { FileEntity } from "./file.entity";
import { CreateFolderDto, UpdateFolderDto } from "./files.dto";
import { FilesService } from "./files.service";
import { Folder } from "./folder.entity";
import { UploadService } from "./upload.service";
import { UploadSession } from "./upload-session.entity";

@Injectable()
export class FoldersService {
  constructor(
    @InjectRepository(Folder) private readonly folders: Repository<Folder>,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @InjectRepository(UploadSession)
    private readonly uploads: Repository<UploadSession>,
    @Inject(FilesService) private readonly fileService: FilesService,
    @Inject(UploadService) private readonly uploadService: UploadService,
  ) {}

  async create(dto: CreateFolderDto, ownerId: string): Promise<Folder> {
    const name = this.validName(dto.name);
    await this.fileService.requireFolder(dto.parentId ?? null);
    return this.folders.save(
      this.folders.create({ name, parentId: dto.parentId ?? null, ownerId }),
    );
  }

  list(parentId?: string, all = false): Promise<Folder[]> {
    return this.folders.find({
      where: all ? {} : { parentId: parentId ?? IsNull() },
      order: { name: "ASC", id: "ASC" },
    });
  }

  async update(id: string, dto: UpdateFolderDto): Promise<Folder> {
    const folder = await this.get(id);
    if (dto.name !== undefined) folder.name = this.validName(dto.name);
    if (dto.parentId !== undefined) {
      if (dto.parentId === id)
        throw new BadRequestException("Folder cannot contain itself");
      let cursor = dto.parentId;
      const seen = new Set<string>();
      while (cursor) {
        if (cursor === id || seen.has(cursor))
          throw new BadRequestException("Folder move would create a cycle");
        seen.add(cursor);
        cursor = (await this.get(cursor)).parentId;
      }
      folder.parentId = dto.parentId;
    }
    return this.folders.save(folder);
  }

  async delete(id: string, force: boolean): Promise<void> {
    await this.get(id);
    const children = await this.folders.findBy({ parentId: id });
    const files = await this.files.findBy({ folderId: id });
    const uploads = await this.uploads.findBy({ folderId: id });
    if (!force && (children.length || files.length || uploads.length)) {
      throw new ConflictException("Folder is not empty");
    }
    if (force) {
      for (const child of children) await this.delete(child.id, true);
      for (const file of files) await this.fileService.delete(file.id);
      for (const upload of uploads) {
        if (!upload.fileId) await this.uploadService.cancel(upload.id);
      }
    }
    await this.files
      .createQueryBuilder()
      .update(FileEntity)
      .set({ folderId: null })
      .where("folder_id = :id", { id })
      .execute();
    await this.uploads.update({ folderId: id }, { folderId: null });
    await this.folders.delete(id);
  }

  private async get(id: string): Promise<Folder> {
    const folder = await this.folders.findOneBy({ id });
    if (!folder) throw new NotFoundException("Folder not found");
    return folder;
  }

  private validName(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException("Name is required");
    return trimmed;
  }
}
