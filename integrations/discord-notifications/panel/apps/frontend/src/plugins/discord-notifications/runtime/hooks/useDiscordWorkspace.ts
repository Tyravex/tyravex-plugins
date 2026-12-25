import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { useTranslation } from "react-i18next";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { defaultTemplate, sampleEvent } from "../../contracts/template";
import {
  EVENTS,
  type Connection,
  type Delivery,
  type Language,
  type PluginState,
} from "../../contracts/types";
import { discordApi } from "../api/discordApi";
import { useDiscordTranslation } from "../lib/translation";
export function newConnection(
  language: Language,
  name: string,
  scope: Connection["scope"],
): Connection {
  return {
    id: "draft-" + crypto.randomUUID(),
    version: 0,
    name,
    scope,
    enabled: false,
    language,
    serviceIds: [],
    events: EVENTS.filter((key) => scope === "admin" || key !== "system.alert"),
    template: defaultTemplate(language),
    hasWebhook: false,
    createdAt: new Date().toISOString(),
  };
}
export function useDiscordWorkspace(
  preview: boolean,
  scope: Connection["scope"],
) {
  const { i18n } = useTranslation(),
    { t } = useDiscordTranslation(),
    client = useQueryClient();
  const user = useAuthStore((s) => s.user),
    session = useAuthStore((s) => s.sessionVersion),
    sessionKey = `${user?.id}:${session}`;
  const language: Language = i18n.language.startsWith("pl")
    ? "pl"
    : i18n.language.startsWith("de")
      ? "de"
      : "en";
  const initial: Connection = {
    ...newConnection(language, "Hosting Discord", scope),
    id: "preview-connection",
    version: 1,
    enabled: true,
    serviceIds: ["example-service-01"],
    hasWebhook: true,
  };
  const [demo, setDemo] = useState<PluginState>({
    available: true,
    canManageAdmin: true,
    connections: [initial],
    services: [
      { id: "example-service-01", name: "Minecraft Demo" },
      { id: "example-bot-02", name: "Discord Bot Demo" },
    ],
    history: [],
    hasMore: false,
  });
  const [selected, setSelected] = useScopedState<string>(
      [sessionKey, scope],
      "",
    ),
    [draft, setDraft] = useScopedState<Connection | null>(
      [sessionKey, scope],
      null,
    ),
    [url, setUrl] = useScopedState([sessionKey, scope], ""),
    [busy, setBusy] = useScopedState([sessionKey, scope], false),
    [error, setError] = useScopedState([sessionKey, scope], ""),
    [notice, setNotice] = useScopedState([sessionKey, scope], ""),
    [page, setPage] = useScopedState([sessionKey, scope], 1);
  const queryKey = ["discord-workspace", sessionKey, scope, page];
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => discordApi.state(scope, page, signal),
    enabled: !preview && !!user?.id,
    retry: false,
    gcTime: 0,
    refetchInterval: 5000,
  });
  const data = preview ? demo : query.data;
  const persisted =
    data?.connections.find((row) => row.id === selected) ??
    data?.connections[0] ??
    null;
  const connection = draft ?? persisted;
  const dirty =
    !!url ||
    (!!draft &&
      (draft.id.startsWith("draft-") ||
        JSON.stringify(draft) !==
          JSON.stringify(
            data?.connections.find((row) => row.id === draft.id),
          )));
  const guard = useUnsavedChanges(dirty);
  const current = () => {
    const state = useAuthStore.getState();
    return `${state.user?.id}:${state.sessionVersion}` === sessionKey;
  };

  const select = (id: string) =>
    guard.requestAction(() => {
      setSelected(id);
      setDraft(null);
      setUrl("");
      setError("");
      setNotice("");
    });
  const change = (value: Connection) => {
    setDraft(value);
    setNotice("");
  };
  const add = () =>
    guard.requestAction(() => {
      setDraft(newConnection(language, t("draftName"), scope));
      setUrl("");
      setNotice("");
      setError("");
    });
  const refresh = async () => {
    if (current())
      await client.invalidateQueries({
        queryKey: ["discord-workspace", sessionKey, scope],
      });
  };
  async function run(work: () => Promise<unknown>) {
    if (busy || !current()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (reason) {
      if (current()) {
        const code = getApiErrorMessage(reason);
        setError(t("error_" + code, { defaultValue: t("error") }));
      }
    } finally {
      if (current()) setBusy(false);
    }
  }
  const save = () =>
    run(async () => {
      if (!connection) return;
      if (preview) {
        const row = {
          ...connection,
          id: connection.id.replace(/^draft-/, "preview-"),
          version: connection.version + 1,
          hasWebhook: true,
        };
        setDemo((value) => ({
          ...value,
          connections: [
            row,
            ...value.connections.filter(
              (item) => item.id !== row.id && item.id !== connection.id,
            ),
          ],
        }));
        setSelected(row.id);
      } else {
        const row = await discordApi.save(connection, url);
        if (!current()) return;
        setSelected(row.id);
        await refresh();
      }
      if (!current()) return;
      setDraft(null);
      setUrl("");
      guard.markSaved();
      setNotice(t("saved"));
    });
  const remove = () =>
    run(async () => {
      if (!connection) return;
      if (preview)
        setDemo((value) => ({
          ...value,
          connections: value.connections.filter(
            (row) => row.id !== connection.id,
          ),
          history: value.history.filter(
            (row) => row.connectionId !== connection.id,
          ),
        }));
      else {
        await discordApi.remove(connection.id);
        await refresh();
      }
      if (current()) {
        setSelected("");
        setDraft(null);
        setUrl("");
        guard.markSaved();
      }
    });
  const simulate = (failed: boolean, event = sampleEvent("test")) => {
    if (!connection?.enabled) {
      setError(t("error_DISCORD_CONNECTION_DISABLED"));
      return;
    }
    if (event.kind !== "test" && !connection.events.includes(event.kind)) {
      setError(t("eventDisabled"));
      return;
    }
    const entry: Delivery = {
      id: crypto.randomUUID(),
      connectionId: connection.id,
      connectionName: connection.name,
      event,
      status: failed ? "FAILED" : "DELIVERED",
      attempts: 1,
      code: failed ? "WEBHOOK_UNAVAILABLE" : "DELIVERED",
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    };
    setDemo((value) => ({
      ...value,
      history: [entry, ...value.history].slice(0, 100),
    }));
    setNotice(t("saved"));
  };
  const test = () =>
    run(async () => {
      if (!connection) return;
      if (preview) {
        simulate(false);
        return;
      }
      await discordApi.test(connection.id);
      if (current()) {
        setNotice(t("queued"));
        await refresh();
      }
    });
  return {
    preview,
    scope,
    data,
    query,
    connection,
    change,
    selected: persisted?.id,
    select,
    add,
    url,
    setUrl,
    busy,
    error,
    notice,
    dirty,
    save,
    remove,
    test,
    simulate,
    page,
    setPage,
    refresh,
    guard,
    discard: () => {
      setDraft(null);
      setUrl("");
      setError("");
      guard.markSaved();
    },
  };
}
export type DiscordWorkspace = ReturnType<typeof useDiscordWorkspace>;
