import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rolesApi } from "./rolesApi";

const key = ["admin-roles"] as const;
export const useAdminRoles = () => useQuery({ queryKey: key, queryFn: rolesApi.list });

export function useCreateRole() {
  const client = useQueryClient();
  return useMutation({ mutationFn: rolesApi.create, onSuccess: () => void client.invalidateQueries({ queryKey: key }) });
}
export function useUpdateRole() {
  const client = useQueryClient();
  return useMutation({ mutationFn: rolesApi.update, onSuccess: () => void client.invalidateQueries({ queryKey: key }) });
}
export function useDeleteRole() {
  const client = useQueryClient();
  return useMutation({ mutationFn: rolesApi.remove, onSuccess: () => void client.invalidateQueries({ queryKey: key }) });
}
