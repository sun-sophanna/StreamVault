import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { AdminUser } from "./workspaceApi";
import { usersApi, type UserFilters, type UserPage } from "./usersApi";

const root = ["admin-users-page"] as const;
const invalidate = (client: QueryClient) => {
  void client.invalidateQueries({ queryKey: root });
  void client.invalidateQueries({ queryKey: ["admin-users"] });
};
export const useUsersPage = (filters: UserFilters) =>
  useQuery({ queryKey: [...root, filters], queryFn: () => usersApi.list(filters) });
export const useAdminUserSessions = (id: string | null) =>
  useQuery({ queryKey: ["admin-user-sessions", id], queryFn: () => usersApi.sessions(id!), enabled: Boolean(id) });
export const useAdminUserActivity = (id: string | null) =>
  useQuery({ queryKey: ["admin-user-activity", id], queryFn: () => usersApi.activity(id!), enabled: Boolean(id) });
export const useAdminWatchHistory = (id: string | null) =>
  useQuery({ queryKey: ["admin-user-watch", id], queryFn: () => usersApi.watchHistory(id!), enabled: Boolean(id) });

export function useUserMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; changes: Partial<Pick<AdminUser, "displayName" | "phone" | "avatarFileId" | "locale" | "roleId">> }) => usersApi.update(input.id, input.changes),
    onMutate: async ({ id, changes }) => {
      await client.cancelQueries({ queryKey: root });
      const previous = client.getQueriesData<UserPage>({ queryKey: root });
      client.setQueriesData<UserPage>({ queryKey: root }, (page) => page ? {
        ...page, items: page.items.map((user) => user.id === id ? { ...user, ...changes } : user),
      } : page);
      return { previous };
    },
    onError: (_error, _input, context) => context?.previous.forEach(([key, value]) => client.setQueryData(key, value)),
    onSettled: () => invalidate(client),
  });
}

export function useStatusMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; status: AdminUser["status"]; reason?: string; until?: string }) => usersApi.status(input.id, input),
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: root });
      const previous = client.getQueriesData<UserPage>({ queryKey: root });
      client.setQueriesData<UserPage>({ queryKey: root }, (page) => page ? {
        ...page, items: page.items.map((user) => user.id === id ? { ...user, status } : user),
      } : page);
      return { previous };
    },
    onError: (_error, _input, context) => context?.previous.forEach(([key, value]) => client.setQueryData(key, value)),
    onSettled: () => invalidate(client),
  });
}

export function useUsersAction() {
  const client = useQueryClient();
  return useMutation({ mutationFn: async (action: () => Promise<unknown>) => action(), onSuccess: () => invalidate(client) });
}
