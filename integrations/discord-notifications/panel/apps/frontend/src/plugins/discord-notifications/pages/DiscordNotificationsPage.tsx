import { useState } from "react";
import {
  Bell,
  Plug,
  SlidersHorizontal,
  Palette,
  History,
  Eye,
  RefreshCw,
  Plus,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuthStore } from "@/app/store/auth.store";
import { usePanelBranding } from "@/shared/branding/branding";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import { useDiscordTranslation } from "../runtime/lib/translation";
import { useDiscordWorkspace } from "../runtime/hooks/useDiscordWorkspace";
import { ConnectionEditor } from "../runtime/components/ConnectionEditor";
import { EventSelector } from "../runtime/components/EventSelector";
import { TemplateEditor } from "../runtime/components/TemplateEditor";
import { MessagePreview } from "../runtime/components/MessagePreview";
import { DeliveryHistory } from "../runtime/components/DeliveryHistory";
import { EVENTS, type EventKind } from "../contracts/types";
import {
  defaultTemplate,
  sampleEvent,
  validateTemplate,
} from "../contracts/template";
const tabs = [
  ["connections", Plug],
  ["events", SlidersHorizontal],
  ["templates", Palette],
  ["history", History],
] as const;
export function DiscordNotificationsPage({
  preview = false,
  admin = false,
}: {
  preview?: boolean;
  admin?: boolean;
}) {
  const user = useAuthStore((s) => s.user),
    session = useAuthStore((s) => s.sessionVersion);
  const [previewAdmin, setPreviewAdmin] = useState(false);
  const activeAdmin = preview ? previewAdmin : admin;
  return (
    <Workspace
      key={`${user?.id}:${session}:${preview}:${activeAdmin}`}
      preview={preview}
      admin={activeAdmin}
      onPreviewScope={setPreviewAdmin}
    />
  );
}
function Workspace({
  preview,
  admin,
  onPreviewScope,
}: {
  preview: boolean;
  admin: boolean;
  onPreviewScope: (admin: boolean) => void;
}) {
  const { t } = useDiscordTranslation(),
    { panelName } = usePanelBranding();
  const w = useDiscordWorkspace(preview, admin ? "admin" : "personal");
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("connections"),
    [eventKind, setEventKind] = useState<EventKind>("schedule.completed"),
    [dialog, setDialog] = useState<"delete" | "test" | "defaults" | null>(null);
  const row = w.connection,
    sample = sampleEvent(eventKind);
  const event = {
    ...sample,
    serviceId: row?.serviceIds[0] ?? sample.serviceId,
    serviceName:
      w.data?.services.find((service) => service.id === row?.serviceIds[0])
        ?.name ?? sample.serviceName,
  };
  const canSave =
    !!row &&
    validateTemplate(row.template) &&
    !!row.name.trim() &&
    row.events.length > 0 &&
    (admin || row.serviceIds.length > 0) &&
    (preview || row.hasWebhook || !!w.url);
  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:py-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="rounded-2xl border border-primary/25 bg-primary/10 p-3 text-primary">
            <Bell size={25} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold sm:text-2xl">{t("title")}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
              {t("description")}
            </p>
            <span className="mt-2 inline-flex rounded-md bg-primary/10 px-2 py-1 text-[11px] text-primary">
              {t(preview ? "preview" : admin ? "admin" : "personal")}
            </span>
            {preview && (
              <label className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span>{t("previewScope")}</span>
                <select
                  className={formStyles.input + " w-auto"}
                  value={admin ? "admin" : "personal"}
                  onChange={(event) =>
                    w.guard.requestAction(() =>
                      onPreviewScope(event.target.value === "admin"),
                    )
                  }
                >
                  <option value="personal">{t("personal")}</option>
                  <option value="admin">{t("admin")}</option>
                </select>
              </label>
            )}
          </div>
        </div>
        {!preview && (
          <button
            className={formStyles.secondary}
            onClick={() => void w.refresh()}
          >
            <RefreshCw size={15} />
            {t("refresh")}
          </button>
        )}
      </header>
      {preview && (
        <p
          role="note"
          className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-sm leading-6 text-text-secondary"
        >
          {t("previewHelp")}
        </p>
      )}
      {w.query.isPending && !preview ? (
        <p role="status">{t("loading")}</p>
      ) : w.query.isError && !preview ? (
        <p role="alert" className="text-status-danger">
          {t("error")}
        </p>
      ) : w.data && !w.data.available ? (
        <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
          <p>{t("notInstalled")}</p>
          <Link
            className={formStyles.primary}
            to="/admin/plugins/discord-notifications/preview"
          >
            {t("openPreview")}
          </Link>
        </div>
      ) : (
        <>
          <nav
            aria-label={t("title")}
            className="flex gap-1 overflow-x-auto rounded-xl border border-border-subtle bg-surface p-1.5"
          >
            {tabs.map(([key, Icon]) => (
              <button
                type="button"
                key={key}
                aria-current={tab === key ? "page" : undefined}
                onClick={() => setTab(key)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition ${tab === key ? "bg-primary/15 font-medium text-primary" : "text-text-secondary hover:bg-white/5"}`}
              >
                <Icon size={16} aria-hidden="true" />
                {t(key)}
              </button>
            ))}
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-w-0 flex-1 items-center gap-3 text-sm">
              <span className="shrink-0">{t("selectConnection")}</span>
              <select
                className={formStyles.input + " max-w-sm min-w-0"}
                value={row?.id ?? ""}
                onChange={(e) => w.select(e.target.value)}
              >
                {w.data?.connections.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.name}
                  </option>
                ))}
                {row?.id.startsWith("draft-") && (
                  <option value={row.id}>{t("draftName")}</option>
                )}
              </select>
            </label>
            <button
              className={formStyles.secondary}
              disabled={w.busy}
              onClick={() => {
                w.add();
                setTab("connections");
              }}
            >
              <Plus size={15} />
              {t("newConnection")}
            </button>
          </div>
          {row ? (
            <>
              {tab === "history" ? (
                <section className="rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
                  <DeliveryHistory workspace={w} />
                </section>
              ) : (
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
                  <section className="min-w-0 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
                    <fieldset disabled={w.busy} className="min-w-0">
                      {tab === "connections" ? (
                        <ConnectionEditor workspace={w} />
                      ) : tab === "events" ? (
                        <EventSelector workspace={w} />
                      ) : (
                        <TemplateEditor
                          workspace={w}
                          onDefaults={() => setDialog("defaults")}
                        />
                      )}
                    </fieldset>
                  </section>
                  <aside className="min-w-0 space-y-4 xl:sticky xl:top-20">
                    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-4 sm:p-5">
                      <h2 className="flex items-center gap-2 font-semibold">
                        <Eye size={18} className="text-primary" />
                        {t("livePreview")}
                      </h2>
                      <label className="block space-y-2 text-xs">
                        <span>{t("previewEvent")}</span>
                        <select
                          value={eventKind}
                          onChange={(e) =>
                            setEventKind(e.target.value as EventKind)
                          }
                          className={formStyles.input}
                        >
                          {[
                            ...EVENTS.filter(
                              (key) => admin || key !== "system.alert",
                            ),
                            "test",
                          ].map((key) => (
                            <option key={key} value={key}>
                              {t("event_" + key)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <MessagePreview
                        connection={row}
                        event={event}
                        panelName={panelName}
                      />
                      <p className="text-xs leading-5 text-text-secondary">
                        {t("approximation")}
                      </p>
                    </section>
                    {preview && (
                      <section className="space-y-3 rounded-2xl border border-border-subtle bg-surface p-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            className={formStyles.secondary}
                            onClick={() => w.simulate(false, event)}
                          >
                            {t("simulateEvent")}
                          </button>
                          <button
                            className={formStyles.secondary}
                            onClick={() => w.simulate(true, event)}
                          >
                            {t("simulateFailure")}
                          </button>
                        </div>
                        <p className="text-xs text-text-secondary">
                          {t("previewHelp")}
                        </p>
                      </section>
                    )}
                  </aside>
                </div>
              )}
              {w.error && (
                <p
                  role="alert"
                  className="rounded-xl border border-status-danger/30 p-3 text-sm text-status-danger"
                >
                  {w.error}
                </p>
              )}
              {w.notice && (
                <p role="status" className="text-sm text-status-success">
                  {w.notice}
                </p>
              )}
              {tab !== "history" && (
                <footer className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-3">
                  <span className="text-xs text-text-secondary">
                    {w.dirty ? t("unsaved") : t("saved")}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={formStyles.secondary}
                      disabled={w.busy || !w.dirty}
                      onClick={() => w.guard.requestAction(w.discard)}
                    >
                      {t("cancel")}
                    </button>
                    <button
                      className={formStyles.secondary}
                      disabled={w.busy || row.id.startsWith("draft-")}
                      onClick={() => setDialog("delete")}
                    >
                      {t("delete")}
                    </button>
                    <button
                      className={formStyles.secondary}
                      disabled={
                        w.busy ||
                        w.dirty ||
                        !row.enabled ||
                        row.id.startsWith("draft-")
                      }
                      onClick={() => setDialog("test")}
                    >
                      {t("test")}
                    </button>
                    <button
                      className={formStyles.primary}
                      disabled={w.busy || !w.dirty || !canSave}
                      onClick={() => void w.save()}
                    >
                      {t("save")}
                    </button>
                  </div>
                </footer>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-dashed border-border-subtle p-8 text-center text-text-secondary">
              {t("noConnections")}
            </p>
          )}
        </>
      )}
      <Modal
        open={!!dialog}
        busy={w.busy}
        title={t(
          dialog === "delete"
            ? "delete"
            : dialog === "defaults"
              ? "defaults"
              : "test",
        )}
        onClose={() => setDialog(null)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-6 text-text-secondary">
            {t(
              dialog === "delete"
                ? "deleteHelp"
                : dialog === "defaults"
                  ? "defaultsHelp"
                  : preview
                    ? "previewHelp"
                    : "testHelp",
            )}
          </p>
          <div className="flex justify-end gap-2">
            <button
              className={formStyles.secondary}
              disabled={w.busy}
              onClick={() => setDialog(null)}
            >
              {t("close")}
            </button>
            <button
              className={formStyles.primary}
              disabled={w.busy}
              onClick={() => {
                const operation = dialog;
                setDialog(null);
                if (operation === "delete") void w.remove();
                else if (operation === "test") void w.test();
                else if (row)
                  w.change({ ...row, template: defaultTemplate(row.language) });
              }}
            >
              {t("confirm")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
