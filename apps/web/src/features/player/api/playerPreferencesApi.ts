import type { PlayerPreferences } from "@streamvault/shared";
import { api } from "../../../lib/apiClient";

export async function savePlayerPreferences(value: PlayerPreferences): Promise<PlayerPreferences> {
  return (await api.patch<PlayerPreferences>("/auth/player-preferences", value)).data;
}
