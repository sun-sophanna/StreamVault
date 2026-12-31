import { api } from "../../../lib/apiClient";
import type { AuthUser } from "../authTypes";

export interface AccountSession { id: string; ip: string | null; userAgent: string | null; lastUsedAt: string | null; createdAt: string; current: boolean }
export const accountApi = {
  update: async (input: { displayName?: string; avatarFileId?: string | null; locale?: "km" | "en"; theme?: "system" | "light" | "dark"; notifyNewEpisodes?: boolean }) => (await api.patch<AuthUser>("/me", input)).data,
  uploadAvatar: async (file: File) => { const data = new FormData(); data.append("file", file); return (await api.post<{ avatarFileId: string }>("/me/avatar", data)).data; },
  deleteAvatar: async () => { await api.delete("/me/avatar"); },
  changePassword: async (currentPassword: string, newPassword: string) => { await api.post("/me/change-password", { currentPassword, newPassword }); },
  sessions: async () => (await api.get<AccountSession[]>("/me/sessions")).data,
  revoke: async (id: string) => { await api.delete(`/me/sessions/${id}`); },
  unlinkTelegram: async () => { await api.delete("/me/telegram-link"); },
  telegramCode: async () => (await api.post<{ code: string; expiresAt: string }>("/telegram/link-code")).data,
  deleteAccount: async (password: string) => { await api.delete("/me", { data: { password } }); },
  acceptInvite: async (token: string, password: string) => { await api.post("/auth/accept-invite", { token, password }); },
  requestReset: async (email: string) => { await api.post("/auth/reset-password/request", { email }); },
  confirmReset: async (token: string, password: string) => { await api.post("/auth/reset-password/confirm", { token, password }); },
};
