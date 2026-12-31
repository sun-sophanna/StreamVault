import { SetMetadata } from "@nestjs/common";
import type { Permission } from "@streamvault/shared";

export const PERMISSIONS_KEY = "required_permissions";
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
