import { UserCreatedVia, UserLocale, UserRole, UserStatus, type PlayerPreferences } from "@streamvault/shared";
import { User } from "../users/user.entity";

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
  roleId: string | null;
  displayName: string | null;
  avatarFileId: string | null;
  status: UserStatus;
  createdVia: UserCreatedVia;
  mustChangePassword: boolean;
  locale: UserLocale;
  theme: "system" | "light" | "dark";
  telegramUserId: string | null;
  notifyNewEpisodes: boolean;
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
  ver?: number;
  sid?: string;
}

export interface RefreshClaims {
  sub: string;
  type: "refresh";
  ver?: number;
  sid?: string;
}

export interface AuthenticatedRequest {
  user: User;
  sessionId?: string;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    roleId: user.roleId,
    displayName: user.displayName,
    avatarFileId: user.avatarFileId,
    status: user.status,
    createdVia: user.createdVia,
    mustChangePassword: user.mustChangePassword,
    locale: user.locale,
    theme: user.theme,
    telegramUserId: user.telegramUserId,
    notifyNewEpisodes: Boolean(user.telegramEpisodeAlertsAt),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    playerPreferences: user.playerPreferences,
  };
}
