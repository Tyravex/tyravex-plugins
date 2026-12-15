import { Bell, Eye, Settings2, Download } from "lucide-react";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { nativePluginsApi } from "@/features/plugins/native/nativePlugins";
import { refreshNativePluginAccess } from "@/features/plugins/native/refreshNativePluginAccess";
import { Modal } from "@/shared/ui/dialog/Modal";
import { PLUGIN_ID } from "../../contracts/types";
import { Link } from "react-router-dom";
import { useDiscordTranslation } from "../lib/translation";
import { formStyles } from "@/shared/ui/form/styles";
export function DiscoveryCard() {
  const { t } = useDiscordTranslation();
  const actor = useAuthStore((s) => s.user),
    session = useAuthStore((s) => s.sessionVersion),
    client = useQueryClient();
  const [dialog, setDialog] = useState(false),
    [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const scope = `${actor?.id}:${session}`;
  useEffect(() => {
    setDialog(false);
    setConfirmation("");
    setBusy(false);
    setError(false);
  }, [scope]);
  const current = () => {
    const state = useAuthStore.getState();
    return `${state.user?.id}:${state.sessionVersion}` === scope;
  };
  const canRead = !!actor?.permissions?.includes("plugin:read"),
    canManage = !!actor?.permissions?.includes("plugin:manage");
  const query = useQuery({
    queryKey: ["local-plugins", actor?.id, session],
    queryFn: nativePluginsApi.catalog,
    enabled: canRead,
    retry: false,
  });
  const entry = query.data?.find((row) => row.manifest.id === PLUGIN_ID);
  const install = async () => {
    if (
      busy ||
      !current() ||
      !canRead ||
      !canManage ||
      !entry ||
      entry.installed ||
      confirmation !== PLUGIN_ID
    )
      return;
    setBusy(true);
    setError(false);
    try {
      await nativePluginsApi.install(PLUGIN_ID, confirmation);
      if (!current()) return;
      await client.invalidateQueries({ queryKey: ["local-plugins"] });
      await client.invalidateQueries({ queryKey: ["discord-availability"] });
      await refreshNativePluginAccess(PLUGIN_ID);
      if (current()) setDialog(false);
    } catch {
      if (current()) setError(true);
    } finally {
      if (current()) setBusy(false);
    }
  };
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-5">
        <div className="flex items-start gap-3">
          <Bell size={23} className="mt-1 shrink-0 text-primary" />
          <div>
            <h2 className="font-semibold">{t("title")}</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {t("description")}
            </p>
            <p className="mt-2 text-xs text-primary">{t("localReady")}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/plugins/discord-notifications/preview"
            className={formStyles.primary}
          >
            <Eye size={16} />
            {t("openPreview")}
          </Link>
          {entry?.installed && (
            <Link
              to={
                entry.installed.status === "INSTALLED"
                  ? actor?.permissions.includes("discord:manage") &&
                    actor.permissions.includes("system:read")
                    ? "/admin/plugins/discord-notifications"
                    : "/settings/discord-notifications"
                  : "/admin/plugins/" + PLUGIN_ID
              }
              className={formStyles.secondary}
            >
              <Settings2 size={16} />
              {t("configure")}
            </Link>
          )}
          {entry && !entry.installed && canManage && (
            <button
              type="button"
              className={formStyles.secondary}
              onClick={() => {
                setConfirmation("");
                setError(false);
                setDialog(true);
              }}
            >
              <Download size={16} />
              {t("install")}
            </button>
          )}
        </div>
        {query.isError && (
          <p role="status" className="w-full text-xs text-status-warning">
            {t("catalogUnavailable")}
          </p>
        )}
      </section>
      <Modal
        open={dialog}
        busy={busy}
        title={t("install")}
        onClose={() => setDialog(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-text-secondary">
            {t("installHelp")}
          </p>
          <p className="break-all font-mono text-xs">{PLUGIN_ID}</p>
          <label className="block space-y-2 text-sm">
            <span>{t("confirmInstall")}</span>
            <input
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              autoComplete="off"
              className={formStyles.input}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {t("error")}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              className={formStyles.secondary}
              disabled={busy}
              onClick={() => setDialog(false)}
            >
              {t("close")}
            </button>
            <button
              className={formStyles.primary}
              disabled={busy || !canManage || confirmation !== PLUGIN_ID}
              onClick={() => void install()}
            >
              {t("install")}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
