import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/apiClient";

export interface JobRecord {
  id: string;
  queue: string;
  bullJobId: string;
  type: string;
  targetId: string | null;
  status: string;
  progress: number;
  error: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}
export interface JobList { items: JobRecord[]; total: number; page: number; pageSize: number; failedCount: number; unfinishedCount: number; recentFailed: JobRecord[]; queues: string[] }
export interface JobFilters { queue?: string; status?: string; from?: string; to?: string; page?: number }

export function useJobs(filters: JobFilters = {}, enabled = true) {
  return useQuery({
    queryKey: ["admin-jobs", filters],
    enabled,
    queryFn: async () => (await api.get<JobList>("/admin/jobs", { params: { ...filters, pageSize: 20 } })).data,
    refetchInterval: (query) => (query.state.data?.unfinishedCount ?? 0) > 0 ? 3000 : false,
  });
}

export function useJob(id: string | null) {
  return useQuery({ queryKey: ["admin-job", id], enabled: Boolean(id),
    queryFn: async () => (await api.get<JobRecord>(`/admin/jobs/${id}`)).data,
    refetchInterval: (query) => ["waiting", "active", "delayed"].includes(query.state.data?.status ?? "") ? 3000 : false });
}

export function useJobAction(action: "retry" | "cancel") {
  const client = useQueryClient();
  return useMutation({ mutationFn: async (id: string) => (await api.post<JobRecord>(`/admin/jobs/${id}/${action}`)).data,
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["admin-jobs"] }); void client.invalidateQueries({ queryKey: ["admin-job"] }); } });
}

export async function openQueueBoard(): Promise<void> {
  const popup = window.open("about:blank", "_blank");
  try {
    const { data } = await api.post<{ url: string }>("/admin/jobs/board-ticket");
    const base = new URL(api.defaults.baseURL ?? window.location.origin);
    const url = new URL(data.url, base).toString();
    if (popup) { popup.opener = null; popup.location.replace(url); }
    else window.location.assign(url);
  } catch (error) {
    popup?.close();
    throw error;
  }
}
