import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workspaceApi } from "./workspaceApi";

export const useAdminDashboard = () =>
  useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: workspaceApi.dashboard,
    refetchInterval: 30_000,
  });
export const useAdminUsers = () =>
  useQuery({ queryKey: ["admin-users"], queryFn: workspaceApi.users });
export const useUserActivity = (id: string | null) =>
  useQuery({
    queryKey: ["admin-users", id, "activity"],
    queryFn: () => workspaceApi.activity(id!),
    enabled: Boolean(id),
  });
export const useUpdateAdminUser = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: workspaceApi.updateUser,
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ["admin-users"] }),
  });
};
export const useDeleteAdminUser = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: workspaceApi.deleteUser,
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ["admin-users"] }),
  });
};
export const useAdminTrash = () =>
  useQuery({ queryKey: ["admin-trash"], queryFn: workspaceApi.trash });
export const useRestoreTrash = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: workspaceApi.restore,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["admin-trash"] });
      void client.invalidateQueries({ queryKey: ["admin-media"] });
      void client.invalidateQueries({ queryKey: ["files"] });
    },
  });
};
export const useSystemHealth = () =>
  useQuery({
    queryKey: ["system-health"],
    queryFn: workspaceApi.health,
    refetchInterval: 30_000,
    retry: false,
  });
