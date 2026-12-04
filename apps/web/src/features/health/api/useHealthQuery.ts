import { useQuery } from "@tanstack/react-query";
import type { HealthResponse } from "@streamvault/shared";

export function useHealthQuery() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async (): Promise<HealthResponse> => {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/health`,
      );
      if (!response.ok) {
        throw new Error(`Health request failed: ${response.status}`);
      }
      return (await response.json()) as HealthResponse;
    },
  });
}
