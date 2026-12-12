import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { accountApi } from "./accountApi";
import { meQueryKey } from "./useMeQuery";

export const useAccountSessions = () => useQuery({ queryKey: ["account-sessions"], queryFn: accountApi.sessions });
export function useUpdateAccount() {
  const client = useQueryClient();
  return useMutation({ mutationFn: accountApi.update, onSuccess: (user) => client.setQueryData(meQueryKey, user) });
}
export function useRevokeAccountSession() {
  const client = useQueryClient();
  return useMutation({ mutationFn: accountApi.revoke, onSuccess: () => void client.invalidateQueries({ queryKey: ["account-sessions"] }) });
}
