import { useMutation } from "@tanstack/react-query";
import { login } from "./authApi";

export function useLoginMutation() {
  return useMutation({ mutationFn: login });
}
