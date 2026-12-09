import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { FileEntity } from "../files/file.entity";
import { SiteSetting } from "./site-setting.entity";
import { SettingsService } from "./settings.service";
import {
  AdminSettingsController,
  SiteConfigController,
} from "./settings.controller";

@Module({
  imports: [
    TypeOrmModule.forFeature([SiteSetting, FileEntity, User]),
    JwtModule.register({}),
  ],
  controllers: [SiteConfigController, AdminSettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
