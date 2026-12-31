import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  SiteConfig,
  SiteSettingsGroup,
  SiteSettingsGroups,
} from "@streamvault/shared";
import { siteConfigApi } from "./siteConfigApi";

export const siteConfigKey = ["site-config"] as const;
export const useSiteConfig = () =>
  useQuery({
    queryKey: siteConfigKey,
    queryFn: siteConfigApi.public,
    staleTime: 60_000,
    retry: false,
    refetchInterval: (query) => query.state.status === "error" ? 5_000 : false,
  });
export const useSettingsGroup = <G extends SiteSettingsGroup>(group: G) =>
  useQuery({
    queryKey: ["admin-settings", group],
    queryFn: () => siteConfigApi.group(group),
  });
export const useUpdateSettingsGroup = <G extends SiteSettingsGroup>(
  group: G,
) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      version,
      value,
    }: {
      version: number;
      value: SiteSettingsGroups[G];
    }) => siteConfigApi.update(group, version, value),
    onSuccess: (result) => {
      client.setQueryData(["admin-settings", group], result);
      client.setQueryData<SiteConfig>(siteConfigKey, (old) =>
        old
          ? {
              version: result.version,
              groups: { ...old.groups, [group]: result.value },
            }
          : old,
      );
      void client.invalidateQueries({ queryKey: ["admin-settings"] });
      void client.invalidateQueries({ queryKey: siteConfigKey });
    },
  });
};
