import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { FileEntity } from "./file.entity";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";
import { Folder } from "./folder.entity";
import { FoldersController } from "./folders.controller";
import { FoldersService } from "./folders.service";
import { TransferQueue } from "./transfer.queue";
import { UploadSession } from "./upload-session.entity";
import { UploadService } from "./upload.service";
import { UploadsController } from "./uploads.controller";

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Folder, FileEntity, UploadSession]),
    JwtModule.register({}),
    TelegramModule,
  ],
  controllers: [FoldersController, FilesController, UploadsController],
  providers: [TransferQueue, FilesService, FoldersService, UploadService],
})
export class FilesModule {}
