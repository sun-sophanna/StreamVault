import { UserStatus } from "@streamvault/shared";
import type { User } from "../users/user.entity";

export function isAccountBlocked(
  user: Pick<User, "disabledAt" | "status" | "statusUntil">,
  now = new Date(),
): boolean {
  if (user.status === UserStatus.Banned) return true;
  if (user.status === UserStatus.Suspended)
    return !user.statusUntil || user.statusUntil > now;
  return Boolean(user.disabledAt);
}
