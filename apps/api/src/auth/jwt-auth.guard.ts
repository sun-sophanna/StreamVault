import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { isUUID } from "class-validator";
import { Repository } from "typeorm";
import { User } from "../users/user.entity";
import { AccessClaims, AuthenticatedRequest } from "./auth.types";
import { isAccountBlocked } from "./account-status";
import { AuthSession } from "../users/auth-session.entity";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<
        AuthenticatedRequest & { headers: { authorization?: string }; originalUrl?: string }
      >();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new UnauthorizedException("Missing access token");
    }
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(header.slice(7), {
        secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      });
      if (claims.type !== "access" || !isUUID(claims.sub)) {
        throw new UnauthorizedException("Invalid access token");
      }
      const user = await this.users.findOneBy({ id: claims.sub });
      if (user && (isAccountBlocked(user) || (claims.ver ?? 0) !== user.authTokenVersion))
        throw new UnauthorizedException("Account disabled or session revoked");
      if (!user) {
        throw new UnauthorizedException("Invalid access token");
      }
      if (claims.sid) {
        const session = await this.users.manager.getRepository(AuthSession).findOneBy({ id: claims.sid, userId: user.id });
        if (!session || session.revokedAt) throw new UnauthorizedException("Session revoked");
        request.sessionId = session.id;
      }
      request.user = user;
      if (user.mustChangePassword && !["/auth/me", "/me/change-password", "/auth/logout"].includes(request.originalUrl?.split("?")[0] ?? ""))
        throw new ForbiddenException("Password change required");
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) throw error;
      throw new UnauthorizedException("Invalid access token");
    }
  }
}
