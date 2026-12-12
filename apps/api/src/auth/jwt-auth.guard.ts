import {
  CanActivate,
  ExecutionContext,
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
        AuthenticatedRequest & { headers: { authorization?: string } }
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
      request.user = user;
      return true;
    } catch {
      throw new UnauthorizedException("Invalid access token");
    }
  }
}
