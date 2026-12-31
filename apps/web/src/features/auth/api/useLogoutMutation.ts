import { useMutation } from "@tanstack/react-query";
import { logout } from "./authApi";

export function useLogoutMutation() {
  return useMutation({ mutationFn: logout });
}
