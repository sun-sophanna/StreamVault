export enum HealthStatus {
  Healthy = "healthy",
}

export interface HealthResponse {
  status: HealthStatus;
}
