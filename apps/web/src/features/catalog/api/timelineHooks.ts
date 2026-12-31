import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { UserLocale } from "@streamvault/shared";
import { timelineApi, type TimelineParams } from "./timelineApi";

export const useTimeline = (params: TimelineParams, enabled: boolean) => useInfiniteQuery({
  queryKey: ["timeline", params], initialPageParam: "" as string,
  queryFn: ({ pageParam }) => timelineApi.page(params, pageParam || undefined),
  getNextPageParam: (page) => page.nextCursor ?? undefined, enabled,
});
export const useTimelineCategories = (lang: UserLocale, enabled: boolean) => useQuery({
  queryKey: ["timeline-categories", lang], queryFn: () => timelineApi.categories(lang), enabled, staleTime: 60_000,
});
export const useTimelineNewest = (params: TimelineParams, enabled: boolean) => useQuery({
  queryKey: ["timeline-newest", params], queryFn: () => timelineApi.page(params, undefined, true), enabled,
  refetchInterval: enabled ? 60_000 : false, refetchIntervalInBackground: false,
});
