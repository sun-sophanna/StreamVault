import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { FileEntity } from "../files/file.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { VideoJobsService } from "./video-jobs.service";
import { HlsJobsService } from "./hls-jobs.service";
import { HlsStorageService } from "./hls-storage.service";
import { AdminJobsController } from "./admin-jobs.controller";
import { AuthModule } from "../auth/auth.module";
import { JwtModule } from "@nestjs/jwt";
import { User } from "../users/user.entity";

@Module({
  imports: [TypeOrmModule.forFeature([FileEntity, User]), TelegramModule, AuthModule, JwtModule.register({})],
  controllers: [AdminJobsController],
  providers: [HlsStorageService, HlsJobsService, VideoJobsService],
  exports: [HlsStorageService, HlsJobsService, VideoJobsService],
})
export class JobsModule {}
