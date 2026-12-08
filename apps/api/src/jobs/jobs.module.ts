import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { VideoJobsService } from "./video-jobs.service";
import { HlsJobsService } from "./hls-jobs.service";
import { HlsStorageService } from "./hls-storage.service";

@Module({
  imports: [TypeOrmModule.forFeature([FileEntity]), TelegramModule],
  providers: [HlsStorageService, HlsJobsService, VideoJobsService],
  exports: [HlsStorageService, HlsJobsService, VideoJobsService],
})
export class JobsModule {}
