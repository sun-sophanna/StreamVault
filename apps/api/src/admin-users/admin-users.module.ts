import { Module } from "@nestjs/common";
import { AdminUsersController } from "./admin-users.controller";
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
  controllers: [AdminUsersController],
})
export class AdminUsersModule {}
