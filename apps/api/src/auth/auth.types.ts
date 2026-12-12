import { UserLocale, UserRole, type PlayerPreferences } from "@streamvault/shared";
import { User } from "../users/user.entity";

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  locale: UserLocale;
  createdAt: Date;
  updatedAt: Date;
  playerPreferences: Partial<PlayerPreferences>;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult extends TokenPair {
  user: PublicUser;
}

export interface AccessClaims {
  sub: string;
  type: "access";
}

export interface RefreshClaims {
  sub: string;
  type: "refresh";
}

export interface AuthenticatedRequest {
  user: User;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    locale: user.locale,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    playerPreferences: user.playerPreferences,
  };
}
