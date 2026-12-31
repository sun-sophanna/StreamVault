import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { FileEntity } from "../files/file.entity";
import { TelegramModule } from "../telegram/telegram.module";
import { RangeCacheService } from "./range-cache.service";
import { StreamingController } from "./streaming.controller";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { JobsModule } from "../jobs/jobs.module";
import { HlsAdminController, HlsController } from "./hls.controller";

@Module({
  imports: [
    TypeOrmModule.forFeature([FileEntity, User]),
    JwtModule.register({}),
    TelegramModule,
    JobsModule,
  ],
  controllers: [StreamingController, HlsController, HlsAdminController],
  providers: [RangeCacheService, JwtAuthGuard, RolesGuard],
})
export class StreamingModule {}
