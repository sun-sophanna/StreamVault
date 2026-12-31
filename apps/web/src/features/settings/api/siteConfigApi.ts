import type {
  SiteConfig,
  SiteSettingsGroup,
  SiteSettingsGroups,
} from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export const siteConfigApi = {
  public: async (): Promise<SiteConfig> =>
    (await api.get<SiteConfig>("/site/config", { timeout: 4_000 })).data,
  group: async <G extends SiteSettingsGroup>(
    group: G,
  ): Promise<{ group: G; version: number; value: SiteSettingsGroups[G] }> =>
    (
      await api.get<{
        group: G;
        version: number;
        value: SiteSettingsGroups[G];
      }>(`/admin/settings/${group}`)
    ).data,
  update: async <G extends SiteSettingsGroup>(
    group: G,
    version: number,
    value: SiteSettingsGroups[G],
  ): Promise<{ group: G; version: number; value: SiteSettingsGroups[G] }> =>
    (
      await api.put<{
        group: G;
        version: number;
        value: SiteSettingsGroups[G];
      }>(`/admin/settings/${group}`, { version, value })
    ).data,
};
