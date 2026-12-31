import { Module } from "@nestjs/common";
import { TrashController } from "./trash.controller";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";

@Module({
  imports: [
    AuditModule,
    AuthModule,
    JwtModule.register({}),
    TypeOrmModule.forFeature([User]),
  ],
  controllers: [TrashController],
})
export class TrashModule {}
