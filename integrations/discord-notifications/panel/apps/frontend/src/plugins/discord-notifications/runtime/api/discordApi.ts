import { api } from "@/shared/api/client";
import type { Connection, PluginState } from "../../contracts/types";
const root = "/plugins/discord-notifications";
export const discordApi = {
  state: async (scope: string, page = 1, signal?: AbortSignal) =>
    (await api.get<PluginState>(root, { params: { scope, page }, signal }))
      .data,
  availability: async (signal?: AbortSignal) =>
    (
      await api.get<{ available: boolean; canManageAdmin: boolean }>(
        root + "/availability",
        { signal },
      )
    ).data,
  save: async (value: Connection, webhookUrl: string) => {
    const body = {
      name: value.name,
      scope: value.scope,
      enabled: value.enabled,
      language: value.language,
      serviceIds: value.serviceIds,
      events: value.events,
      template: value.template,
      version: value.version,
      ...(webhookUrl ? { webhookUrl } : {}),
    };
    return (
      value.id.startsWith("draft-")
        ? await api.post<Connection>(root + "/connections", body)
        : await api.patch<Connection>(
            root + "/connections/" + encodeURIComponent(value.id),
            body,
          )
    ).data;
  },
  remove: async (id: string) =>
    api.delete(root + "/connections/" + encodeURIComponent(id)),
  test: async (id: string) =>
    api.post(root + "/connections/" + encodeURIComponent(id) + "/test", {
      confirm: true,
    }),
};
