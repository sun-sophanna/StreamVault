import { useQuery } from "@tanstack/react-query";
import { me } from "./authApi";

export const meQueryKey = ["auth", "me"] as const;

export function useMeQuery(enabled: boolean) {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: me,
    enabled,
    retry: false,
    refetchInterval: (query) => query.state.status === "error" ? 5_000 : false,
  });
}
