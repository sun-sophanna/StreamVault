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
import { EmailService } from "./email.service";
import { AuthSession } from "../users/auth-session.entity";
import { UserActionToken } from "../users/user-action-token.entity";
import { ActionTokenService } from "./action-token.service";
import { TelegramLink } from "../telegram/telegram-link.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role, AuthSession, UserActionToken, TelegramLink]),
    JwtModule.register({}),
    SettingsModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard, PermissionService, PermissionsGuard, EmailService, ActionTokenService],
  exports: [AuthService, JwtAuthGuard, RolesGuard, PermissionService, PermissionsGuard, EmailService, ActionTokenService],
})
export class AuthModule {}
