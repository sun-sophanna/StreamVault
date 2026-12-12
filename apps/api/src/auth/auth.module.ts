import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../users/user.entity";
import { Role } from "../users/role.entity";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RolesGuard } from "./roles.guard";
import { SettingsModule } from "../settings/settings.module";
import { PermissionService } from "./permission.service";
import { PermissionsGuard } from "./permissions.guard";

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role]),
    JwtModule.register({}),
    SettingsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard, PermissionService, PermissionsGuard],
  exports: [JwtAuthGuard, RolesGuard, PermissionService, PermissionsGuard],
})
export class AuthModule {}
