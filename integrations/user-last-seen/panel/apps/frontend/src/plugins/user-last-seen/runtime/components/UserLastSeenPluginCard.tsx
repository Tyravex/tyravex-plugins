import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useRequestScope } from "@/shared/lib/state/useRequestScope";
import { pluginCompatibility } from "@/features/plugins/sdk/compatibility";
import { Clock3, Eye, Download } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { USER_LAST_SEEN_PLUGIN_ID } from "@/plugins/user-last-seen/contracts";
import {
  resolvePluginPresentation,
  type NativeMarketplacePlugin,
} from "@shared/types";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { Modal } from "@/shared/ui/Modal";
import { userLastSeenPluginApi } from "../api/userLastSeenPluginApi";
import { useUserLastSeenTranslation } from "../lib/useUserLastSeenTranslation";
import { refreshUserLastSeenAccess } from "../lib/refreshUserLastSeenAccess";
import { UserLastSeenPreview } from "./UserLastSeenPreview";
import { userLastSeenPlugin } from "@/plugins/user-last-seen/manifest";

export function UserLastSeenPluginCard({
  onChanged,
  publication,
}: { onChanged?: () => void; publication?: NativeMarketplacePlugin } = {}) {
  const { t } = useUserLastSeenTranslation();
  const { i18n } = useTranslation();
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const scope = `${actor?.id}:${session}`;
  const currentScope = useRequestScope(scope);
  const canRead = !!actor?.permissions.includes("plugin:read");
  const canManage =
    pluginCompatibility(userLastSeenPlugin.compatibility).compatible &&
    !!actor?.permissions.includes("plugin:manage");
  const canDelete = !!actor?.permissions.includes("plugin:delete");
  const query = useQuery({
    queryKey: ["local-plugins", actor?.id],
    queryFn: userLastSeenPluginApi.catalog,
    enabled: canRead,
    retry: false,
  });
  const plugin = canRead
    ? query.data?.find(
        (entry) => entry.manifest.id === USER_LAST_SEEN_PLUGIN_ID,
      )
    : undefined;
  const installed = plugin?.installed;
  const presentation = resolvePluginPresentation(
    USER_LAST_SEEN_PLUGIN_ID,
    i18n?.resolvedLanguage ?? i18n?.language ?? "en",
    publication?.presentation ??
      plugin?.manifest.presentation ??
      userLastSeenPlugin.presentation,
    userLastSeenPlugin,
  );
  const [dialog, setDialog] = useScopedState<
    "preview" | "install" | "uninstall" | null
  >([scope], null);
  const [confirmation, setConfirmation] = useScopedState([scope], "");
  const [deleteData, setDeleteData] = useScopedState([scope], false);
  const [busy, setBusy] = useScopedState([scope], false);
  const [error, setError] = useScopedState([scope], false);
  const [changed, setChanged] = useScopedState([scope], false);

  const open = (value: typeof dialog) => {
    setConfirmation("");
    setDeleteData(false);
    setError(false);
    setDialog(value);
  };
  const run = async (operation: () => Promise<unknown>) => {
    if (busy) return;
    const requestScope = scope;
    setBusy(true);
    setError(false);
    setChanged(false);
    try {
      await operation();
      if (currentScope.current !== requestScope) return;
      await client.invalidateQueries({ queryKey: ["local-plugins"] });
      await refreshUserLastSeenAccess();
      if (currentScope.current !== requestScope) return;
      onChanged?.();
      setDialog(null);
      setConfirmation("");
      setChanged(true);
    } catch {
      if (currentScope.current === requestScope) setError(true);
    } finally {
      if (currentScope.current === requestScope) setBusy(false);
    }
  };
  return (
    <section className="space-y-4 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-surface p-5">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
        {t(
          publication?.publishedVersion
            ? "published"
            : publication
              ? "publicationUnknown"
              : "local",
        )}
      </p>
      <div className="flex flex-wrap items-start gap-4">
        <span className="rounded-2xl bg-primary/15 p-4 text-primary">
          <Clock3 size={28} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{presentation.name}</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {presentation.description}
          </p>
          <p className="mt-2 text-xs text-text-secondary">
            {t("version", {
              version: plugin?.manifest.version ?? userLastSeenPlugin.version,
            })}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2"
          onClick={() => open("preview")}
        >
          <Eye size={16} aria-hidden="true" />
          {t("preview")}
        </button>
      </div>
      {canRead && query.isPending && <p role="status">{t("loading")}</p>}
      {canRead && query.isError && (
        <p role="alert" className="text-sm text-red-300">
          {t("error")}
        </p>
      )}
      {canRead && query.isSuccess && !plugin && (
        <p
          role="note"
          className="rounded-xl border border-amber-400/25 p-3 text-sm text-amber-200"
        >
          {t("hostRequired")}
        </p>
      )}
      {plugin && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span
            className={`rounded-lg px-3 py-1 ${installed?.status === "INSTALLED" ? "bg-emerald-400/10 text-emerald-300" : installed ? "bg-red-400/10 text-red-300" : "bg-surface text-text-secondary"}`}
          >
            {t(
              installed
                ? installed.status === "INSTALLED"
                  ? "active"
                  : "disabled"
                : "notInstalled",
            )}
          </span>
          {installed && (
            <span className="text-xs text-text-secondary">
              {t("installedVersion", { version: installed.version })}
            </span>
          )}
          {!installed && canManage && (
            <button
              type="button"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2"
              onClick={() => open("install")}
            >
              <Download size={16} />
              {t("install")}
            </button>
          )}
          {installed && canManage && (
            <button
              type="button"
              disabled={
                busy || !["INSTALLED", "DISABLED"].includes(installed.status)
              }
              className="rounded-xl border border-border-subtle px-4 py-2"
              onClick={() =>
                void run(() =>
                  userLastSeenPluginApi.toggle(
                    installed.status !== "INSTALLED",
                  ),
                )
              }
            >
              {t(installed.status === "INSTALLED" ? "disable" : "enable")}
            </button>
          )}
          {installed && canDelete && (
            <button
              type="button"
              disabled={busy || installed.status !== "DISABLED"}
              title={
                installed.status !== "DISABLED"
                  ? t("disableBeforeUninstall")
                  : undefined
              }
              className="rounded-xl border border-red-400/30 px-4 py-2 text-red-300 disabled:opacity-40"
              onClick={() => open("uninstall")}
            >
              {t("uninstall")}
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {t("error")}
        </p>
      )}
      {changed && (
        <p role="status" className="text-sm text-emerald-300">
          {t("changed")}
        </p>
      )}
      <Modal
        open={dialog !== null}
        title={t(
          dialog === "preview"
            ? "previewTitle"
            : dialog === "uninstall"
              ? "uninstallTitle"
              : "installTitle",
        )}
        busy={busy}
        onClose={() => open(null)}
      >
        {dialog === "preview" ? (
          <UserLastSeenPreview />
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              {t(dialog === "uninstall" ? "uninstallHelp" : "installHelp")}
            </p>
            {dialog === "uninstall" && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={deleteData}
                  onChange={(event) => setDeleteData(event.target.checked)}
                  disabled={busy}
                />
                {t("deleteData")}
              </label>
            )}
            <label className="block space-y-2 text-sm">
              <span>{t("confirmId", { id: USER_LAST_SEEN_PLUGIN_ID })}</span>
              <input
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                disabled={busy}
                autoComplete="off"
                className="w-full rounded-xl border border-border-subtle bg-surface px-3 py-2 font-mono"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {t("error")}
              </p>
            )}
            <button
              type="button"
              disabled={
                busy ||
                confirmation !== USER_LAST_SEEN_PLUGIN_ID ||
                (dialog === "install"
                  ? !canManage
                  : !canDelete || installed?.status !== "DISABLED")
              }
              className="rounded-xl bg-primary px-4 py-2 disabled:opacity-40"
              onClick={() =>
                void run(() =>
                  dialog === "install"
                    ? userLastSeenPluginApi.install(confirmation)
                    : userLastSeenPluginApi.uninstall(confirmation, deleteData),
                )
              }
            >
              {t("confirm")}
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}
