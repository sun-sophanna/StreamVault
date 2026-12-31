import { api } from "../../../lib/apiClient";
import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  RegisterInput,
} from "../authTypes";

export async function login(input: LoginInput): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>("/auth/login", input);
  return response.data;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>("/auth/register", input);
  return response.data;
}

export async function refresh(refreshToken: string): Promise<AuthResponse> {
  const response = await api.post<AuthResponse>("/auth/refresh", {
    refreshToken,
  });
  return response.data;
}

export async function logout(): Promise<void> {
  await api.post("/auth/logout");
}

export async function me(): Promise<AuthUser> {
  const response = await api.get<AuthUser>("/auth/me");
  return response.data;
}

export async function telegram(initData: string): Promise<AuthResponse> {
  return (await api.post<AuthResponse>("/auth/telegram", { initData })).data;
}

export async function telegramBrowser(data: string): Promise<AuthResponse> {
  return (await api.post<AuthResponse>("/auth/telegram/browser", { data })).data;
}
