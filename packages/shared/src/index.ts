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

export enum UserLocale {
  Khmer = "km",
  English = "en",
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

export * from "./site-settings";
