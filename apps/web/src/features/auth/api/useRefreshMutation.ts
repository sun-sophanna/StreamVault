import { useMutation } from "@tanstack/react-query";
import { refresh } from "./authApi";

export function useRefreshMutation() {
  return useMutation({ mutationFn: refresh });
}
