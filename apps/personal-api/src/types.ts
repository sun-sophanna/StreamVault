export interface PersonalBindings {
  DATABASE_URL: string;
  PERSONAL_OWNER_USER_ID: string;
  PERSONAL_ACCESS_KEY_SHA256: string;
  PERSONAL_TOKEN_SECRET: string;
  ALLOWED_ORIGIN: string;
}

export interface Owner {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  status: string;
  locale: string;
  theme: string;
  avatar_file_id: string | null;
  auth_token_version: number;
  created_at: string;
  updated_at: string;
}

export interface SessionClaims {
  sub: string;
  sid: string;
  ver: number;
  typ: "access" | "refresh";
  exp: number;
  nonce: string;
}
