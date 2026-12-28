import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { SettingsModule } from "../settings/settings.module";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { AlbumsPublicController, ModelsPublicController } from "./albums.public.controller";
import { AlbumsPublicService } from "./albums.public.service";

@Module({
  imports: [TypeOrmModule.forFeature([AlbumModel, AlbumCategory, AlbumEntity, AlbumCategoryMap, AlbumItem]), JwtModule.register({}), SettingsModule],
  controllers: [AlbumsPublicController, ModelsPublicController],
  providers: [AlbumsPublicService],
  exports: [AlbumsPublicService],
})
export class AlbumsModule {}
