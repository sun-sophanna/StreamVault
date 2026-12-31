import { useQuery } from "@tanstack/react-query";
import type { HealthResponse } from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export function useHealthQuery() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async (): Promise<HealthResponse> => {
      const response = await api.get<HealthResponse>("/health");
      return response.data;
    },
  });
}
