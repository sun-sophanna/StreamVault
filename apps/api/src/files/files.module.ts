import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { TelegramChannel } from "../telegram/telegram-channel.entity";
import { FileEntity } from "./file.entity";
import { FilesController } from "./files.controller";
import { FileMediaController } from "./file-media.controller";
import { FilesService } from "./files.service";
import { Folder } from "./folder.entity";
import { FoldersController } from "./folders.controller";
import { FoldersService } from "./folders.service";
import { TransferQueue } from "./transfer.queue";
import { UploadSession } from "./upload-session.entity";
import { UploadService } from "./upload.service";
import { UploadsController } from "./uploads.controller";
import { JobsModule } from "../jobs/jobs.module";
import { AuditModule } from "../audit/audit.module";
import { AlbumImageVariantsQueue } from "../albums/album-image-variants.queue";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Folder,
      FileEntity,
      UploadSession,
      TelegramChannel,
    ]),
    JwtModule.register({}),
    TelegramModule,
    JobsModule,
    AuditModule,
  ],
  controllers: [
    FoldersController,
    FilesController,
    FileMediaController,
    UploadsController,
  ],
  providers: [TransferQueue, FilesService, FoldersService, UploadService, AlbumImageVariantsQueue],
  exports: [UploadService, AlbumImageVariantsQueue],
})
export class FilesModule {}
