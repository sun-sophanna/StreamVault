import axios, { type InternalAxiosRequestConfig } from "axios";
import {
  authExpiredEvent,
  clearTokens,
  getTokens,
  setTokens,
} from "./authStorage";
import type { AuthResponse } from "../features/auth/authTypes";

const baseURL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const api = axios.create({
  baseURL,
  timeout: 10000,
});

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };
let refreshPromise: Promise<AuthResponse> | null = null;

api.interceptors.request.use((config) => {
  const accessToken = getTokens()?.accessToken;
  if (accessToken) config.headers.set("Authorization", `Bearer ${accessToken}`);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) return Promise.reject(error);
    const original = error.config as RetryableConfig | undefined;
    const path = original?.url?.split("?")[0];
    if (
      error.response?.status !== 401 ||
      !original ||
      original._retry ||
      path === "/auth/login" ||
      path === "/auth/register" ||
      path === "/auth/refresh"
    ) {
      return Promise.reject(error);
    }
    const refreshToken = getTokens()?.refreshToken;
    if (!refreshToken) return Promise.reject(error);

    original._retry = true;
    try {
      refreshPromise ??= axios
        .post<AuthResponse>(`${baseURL}/auth/refresh`, { refreshToken })
        .then((response) => response.data)
        .finally(() => {
          refreshPromise = null;
        });
      const tokens = await refreshPromise;
      setTokens(tokens);
      original.headers.set("Authorization", `Bearer ${tokens.accessToken}`);
      return api(original);
    } catch (refreshError) {
      clearTokens();
      window.dispatchEvent(new Event(authExpiredEvent));
      return Promise.reject(refreshError);
    }
  },
);
