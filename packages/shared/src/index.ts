export enum HealthStatus {
  Healthy = "healthy",
}

export interface HealthResponse {
  status: HealthStatus;
}

export enum UserRole {
  Admin = "admin",
  Editor = "editor",
  Viewer = "viewer",
}

export enum UserStatus {
  Active = "active",
  Suspended = "suspended",
  Banned = "banned",
}

export enum UserCreatedVia {
  Email = "email",
  Telegram = "telegram",
  Admin = "admin",
  Invite = "invite",
}

export enum UserLocale {
  Khmer = "km",
  English = "en",
}

export interface CaptionPreferences {
  fontSize: "S" | "M" | "L" | "XL";
  textColor: "white" | "yellow" | "cyan";
  background: "none" | "semi" | "solid";
  backgroundOpacity: number;
  fontFamily: "khmer" | "sans" | "serif" | "mono";
  edge: "none" | "shadow" | "outline";
  verticalPosition: number;
  delaySeconds: number;
}

export interface PlayerPreferences {
  quality: "auto" | "480p" | "720p" | "1080p";
  subtitleLanguage: "off" | "km" | "en";
  captions: CaptionPreferences;
}

export enum FileStatus {
  Uploading = "uploading",
  Ready = "ready",
  Processing = "processing",
  Failed = "failed",
}

export enum HlsStatus {
  None = "none",
  Queued = "queued",
  Processing = "processing",
  Ready = "ready",
  Failed = "failed",
}

export enum FileSource {
  Upload = "upload",
  Forward = "forward",
  Import = "import",
}

export enum TelegramChannelKind {
  Storage = "storage",
  Source = "source",
}

export enum MediaType {
  Movie = "movie",
  Series = "series",
}

export enum MediaStatus {
  Draft = "draft",
  Scheduled = "scheduled",
  Published = "published",
  Archived = "archived",
}

export enum AgeRating {
  G = "G",
  PG = "PG",
  PG13 = "PG-13",
  R = "R",
  Adults = "18+",
}

export enum QualityBadge {
  SD = "SD",
  HD = "HD",
  FHD = "FHD",
  UHD = "4K",
}

export enum PersonRole {
  Actor = "actor",
  Director = "director",
  Writer = "writer",
}

export enum MediaImageKind {
  Poster = "poster",
  Backdrop = "backdrop",
  Logo = "logo",
  Screenshot = "screenshot",
  Video = "video",
}

export * from "./site-settings";
export * from "./permissions";
