export const PERMISSIONS = [
  "files.read",
  "files.write",
  "files.delete",
  "import.run",
  "media.manage",
  "albums.manage",
  "catalog.publish",
  "settings.manage",
  "users.read",
  "users.manage",
  "roles.manage",
  "analytics.view",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const SYSTEM_ROLE_PERMISSIONS: Record<"admin" | "editor" | "viewer", readonly Permission[]> = {
  admin: PERMISSIONS,
  editor: ["files.read", "files.write", "import.run", "media.manage", "albums.manage", "catalog.publish", "analytics.view"],
  viewer: ["files.read"],
};
