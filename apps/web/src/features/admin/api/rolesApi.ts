import type { Permission } from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export interface AdminRole {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: Permission[];
  userCount: number;
}

export const rolesApi = {
  list: async () => (await api.get<AdminRole[]>("/admin/roles")).data,
  create: async (input: Pick<AdminRole, "name" | "description" | "permissions">) =>
    (await api.post<AdminRole>("/admin/roles", input)).data,
  update: async ({ id, ...input }: { id: string; name?: string; description?: string; permissions?: Permission[] }) =>
    (await api.patch<AdminRole>(`/admin/roles/${id}`, input)).data,
  remove: async (id: string) => { await api.delete(`/admin/roles/${id}`); },
};
