import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AuditModule } from "../audit/audit.module";
import { MeController } from "./me.controller";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "./user.entity";
import { AvatarController } from "./avatar.controller";

@Module({ imports: [AuthModule, AuditModule, JwtModule.register({}), TypeOrmModule.forFeature([User])], controllers: [MeController, AvatarController] })
export class MeModule {}
