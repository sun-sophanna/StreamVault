import { api } from "../../../lib/apiClient";

export interface DashboardData {
  totals: { titles: number; files: number; uploads: number; plays: number };
  channels: Array<{
    id: string;
    title: string;
    usedBytes: string;
    isActive: boolean;
  }>;
  plays: Array<{ day: string; count: number }>;
  topTitles: Array<{ id: string; title: string; plays: number }>;
  recentUploads: Array<{
    id: string;
    name: string;
    size: string;
    status: string;
    createdAt: string;
  }>;
  failedJobs: Array<{
    id: string;
    name: string;
    status: string;
    hlsStatus: string;
  }>;
}
export interface AdminUser {
  id: string;
  email: string;
  role: "admin" | "editor" | "viewer";
  roleId: string | null;
  displayName: string | null;
  avatarFileId: string | null;
  phone: string | null;
  status: "active" | "suspended" | "banned";
  statusReason: string | null;
  statusUntil: string | null;
  createdVia: "email" | "telegram" | "admin" | "invite";
  telegramUserId: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  emailVerifiedAt: string | null;
  locale: string;
  disabledAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface TrashData {
  files: Array<{ id: string; name: string; deletedAt: string }>;
  media: Array<{ id: string; slug: string; deletedAt: string }>;
}
export interface UserActivity {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
}

export const workspaceApi = {
  dashboard: async () =>
    (await api.get<DashboardData>("/admin/dashboard")).data,
  users: async () => (await api.get<{ items: AdminUser[] }>("/admin/users", { params: { pageSize: 100 } })).data.items,
  updateUser: async ({
    id,
    role,
    disabled,
  }: {
    id: string;
    role?: AdminUser["role"];
    disabled?: boolean;
  }) =>
    (await api.patch<AdminUser>(`/admin/users/${id}`, { role, disabled })).data,
  deleteUser: async (id: string) => {
    await api.delete(`/admin/users/${id}`);
  },
  activity: async (id: string) =>
    (await api.get<UserActivity[]>(`/admin/users/${id}/activity`)).data,
  trash: async () => (await api.get<TrashData>("/admin/trash")).data,
  restore: async ({ kind, id }: { kind: "files" | "media"; id: string }) =>
    (
      await api.post<{ restored: boolean }>(
        `/admin/trash/${kind}/${id}/restore`,
      )
    ).data,
  health: async () =>
    (
      await api.get<{ status: string; checks: Record<string, string> }>(
        "/health",
      )
    ).data,
};
