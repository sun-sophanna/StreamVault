import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { SettingsModule } from "../settings/settings.module";
import { FilesModule } from "../files/files.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { User } from "../users/user.entity";
import { Role } from "../users/role.entity";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { AlbumsAdminController } from "./albums.admin.controller";
import { AlbumsAdminService } from "./albums.admin.service";
import { AlbumsPublicController, ModelsPublicController } from "./albums.public.controller";
import { AlbumsPublicService } from "./albums.public.service";

@Module({
  imports: [TypeOrmModule.forFeature([AlbumModel, AlbumCategory, AlbumEntity, AlbumCategoryMap, AlbumItem, User, Role]), JwtModule.register({}), SettingsModule, FilesModule, AuditModule, AuthModule],
  controllers: [AlbumsPublicController, ModelsPublicController, AlbumsAdminController],
  providers: [AlbumsPublicService, AlbumsAdminService],
  exports: [AlbumsPublicService],
})
export class AlbumsModule {}
