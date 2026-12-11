import type { FunctionalPluginManifest } from "@shared/types";
import { USER_LAST_SEEN_PLUGIN_ID } from "@/plugins/user-last-seen/contracts";
import { api } from "@/shared/api/client";

export interface LocalUserLastSeenPlugin {
  manifest: FunctionalPluginManifest;
  source: "BUNDLED";
  installed: { status: string; version: string } | null;
}
const endpoint = `/admin/local-plugins/${USER_LAST_SEEN_PLUGIN_ID}`;
export const userLastSeenPluginApi = {
  catalog: async () =>
    (await api.get<LocalUserLastSeenPlugin[]>("/admin/local-plugins")).data,
  install: async (confirmation: string) =>
    api.post(`${endpoint}/install`, { confirmation }),
  uninstall: async (confirmation: string, deleteData: boolean) =>
    api.post(`${endpoint}/uninstall`, { confirmation, deleteData }),
  toggle: async (enabled: boolean) =>
    api.post(
      `/admin/plugins/${USER_LAST_SEEN_PLUGIN_ID}/${enabled ? "enable" : "disable"}`,
    ),
};
