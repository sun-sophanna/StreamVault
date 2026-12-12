import type { UserLocale, UserRole, PlayerPreferences } from "@streamvault/shared";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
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
