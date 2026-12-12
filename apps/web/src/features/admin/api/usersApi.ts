import { api } from "../../../lib/apiClient";
import type { AdminUser, UserActivity } from "./workspaceApi";

export interface UserFilters {
  search?: string; role?: string; status?: string; createdVia?: string;
  createdFrom?: string; createdTo?: string; lastLoginFrom?: string; lastLoginTo?: string;
  sort?: "createdAt" | "lastLoginAt" | "email" | "displayName";
  order?: "ASC" | "DESC"; page?: number; pageSize?: number;
}
export interface UserPage { items: AdminUser[]; total: number; page: number; pageSize: number }
export interface UserSession { id: string; ip: string | null; userAgent: string | null; lastUsedAt: string | null; revokedAt: string | null; createdAt: string }
export interface WatchEntry { id: string; mediaId: string; slug: string; title: string | null; episodeId: string | null; positionSec: number; updatedAt: string }

export const usersApi = {
  list: async (filters: UserFilters) => (await api.get<UserPage>("/admin/users", { params: filters })).data,
  create: async (input: { email: string; password: string; displayName?: string; roleId?: string }) =>
    (await api.post<AdminUser>("/admin/users", input)).data,
  invite: async (input: { email: string; displayName?: string; roleId?: string }) =>
    (await api.post<AdminUser>("/admin/users/invite", input)).data,
  update: async (id: string, input: Partial<Pick<AdminUser, "displayName" | "phone" | "avatarFileId" | "locale" | "roleId">>) =>
    (await api.patch<AdminUser>(`/admin/users/${id}`, input)).data,
  status: async (id: string, input: { status: AdminUser["status"]; reason?: string; until?: string }) =>
    (await api.patch<AdminUser>(`/admin/users/${id}/status`, input)).data,
  remove: async (id: string, anonymize = false) => { await api.delete(`/admin/users/${id}`, { params: { anonymize } }); },
  resetPassword: async (id: string) => { await api.post(`/admin/users/${id}/reset-password`); },
  forceLogout: async (id: string) => { await api.post(`/admin/users/${id}/force-logout`); },
  sessions: async (id: string) => (await api.get<UserSession[]>(`/admin/users/${id}/sessions`)).data,
  revokeSession: async (id: string, sessionId: string) => { await api.delete(`/admin/users/${id}/sessions/${sessionId}`); },
  linkTelegram: async (id: string, telegramUserId: string) => (await api.post(`/admin/users/${id}/telegram-link`, { telegramUserId })).data,
  unlinkTelegram: async (id: string) => { await api.delete(`/admin/users/${id}/telegram-link`); },
  activity: async (id: string) => (await api.get<UserActivity[]>(`/admin/users/${id}/activity`)).data,
  watchHistory: async (id: string) => (await api.get<WatchEntry[]>(`/admin/users/${id}/watch-history`)).data,
  bulk: async (input: { ids: string[]; action: "role" | "suspend" | "delete"; roleId?: string; reason?: string }) =>
    (await api.post<{ count: number }>("/admin/users/bulk", input)).data,
  exportCsv: async (filters: UserFilters) => (await api.get<Blob>("/admin/users/export", { params: filters, responseType: "blob" })).data,
};
