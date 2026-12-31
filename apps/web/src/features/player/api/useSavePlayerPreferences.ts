import { useMutation, useQueryClient } from "@tanstack/react-query";
import { meQueryKey } from "../../auth/api/useMeQuery";
import { savePlayerPreferences } from "./playerPreferencesApi";
import type { AuthUser } from "../../auth/authTypes";

export function useSavePlayerPreferences() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: savePlayerPreferences,
    onSuccess: (playerPreferences) => {
      client.setQueryData<AuthUser>(meQueryKey, (user) => user ? { ...user, playerPreferences } : user);
    },
  });
}
