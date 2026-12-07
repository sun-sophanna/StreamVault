import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { VideoJobsService } from "./video-jobs.service";

@Module({
  imports: [TypeOrmModule.forFeature([FileEntity]), TelegramModule],
  providers: [VideoJobsService],
  exports: [VideoJobsService],
})
export class JobsModule {}
