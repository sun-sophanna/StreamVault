import type { UserLocale, UserRole, PlayerPreferences, Permission, UserStatus, UserCreatedVia } from "@streamvault/shared";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  roleId?: string | null;
  permissions?: Permission[];
  displayName?: string | null;
  avatarFileId?: string | null;
  telegramUserId?: string | null;
  notifyNewEpisodes?: boolean;
  theme?: "system" | "light" | "dark";
  status?: UserStatus;
  createdVia?: UserCreatedVia;
  mustChangePassword?: boolean;
  locale: UserLocale;
  createdAt: string;
  updatedAt: string;
  playerPreferences?: Partial<PlayerPreferences>;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  locale: UserLocale;
}
