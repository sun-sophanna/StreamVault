import { SYSTEM_ROLE_PERMISSIONS, type Permission } from "@streamvault/shared";
import { useAuth } from "./AuthProvider";

export function usePermission(permission: Permission): boolean {
  const { user } = useAuth();
  if (!user) return false;
  return (user.permissions ?? SYSTEM_ROLE_PERMISSIONS[user.role]).includes(permission);
}
