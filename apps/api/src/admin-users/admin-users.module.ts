import { Module } from "@nestjs/common";
import { AdminUsersController } from "./admin-users.controller";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { AdminRolesController } from "./admin-roles.controller";
import { Role } from "../users/role.entity";

@Module({
  imports: [
    AuditModule,
    AuthModule,
    JwtModule.register({}),
    TypeOrmModule.forFeature([User, Role]),
  ],
  controllers: [AdminUsersController, AdminRolesController],
})
export class AdminUsersModule {}
