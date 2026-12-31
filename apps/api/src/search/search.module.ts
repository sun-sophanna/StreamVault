import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { MediaModule } from "../media/media.module";
import { User } from "../users/user.entity";
import { SearchController } from "./search.controller";
import { SearchHistory } from "./search-history.entity";
import { SearchService } from "./search.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([SearchHistory, User]),
    JwtModule.register({}),
    AuthModule,
    MediaModule,
  ],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
