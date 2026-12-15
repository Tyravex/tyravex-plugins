import { useState } from "react";
import { formStyles } from "@/shared/ui/form/styles";
import type { DiscordWorkspace } from "../hooks/useDiscordWorkspace";
import { useDiscordTranslation } from "../lib/translation";
export function DeliveryHistory({
  workspace: w,
}: {
  workspace: DiscordWorkspace;
}) {
  const { t, i18n } = useDiscordTranslation(),
    [status, setStatus] = useState("all");
  const rows =
    w.data?.history.filter(
      (row) => status === "all" || row.status === status,
    ) ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("history")}</h2>
        <label className="flex items-center gap-2 text-xs">
          <span>{t("filterStatus")}</span>
          <select
            className={formStyles.input}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">{t("allStatuses")}</option>
            {[
              "PENDING",
              "SENDING",
              "DELIVERED",
              "FAILED",
              "UNKNOWN",
              "CANCELLED",
            ].map((key) => (
              <option key={key} value={key}>
                {t("status_" + key)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {t("historyHelp")}
      </p>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li
            key={row.id}
            className="space-y-2 rounded-xl border border-border-subtle p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">
                  {row.connectionName ?? "Discord"} —{" "}
                  {t("event_" + row.event.kind)}
                </p>
                {row.event.serviceName && (
                  <p className="mt-1 break-words text-xs text-text-secondary">
                    {row.event.serviceName} · {row.event.serviceId}
                  </p>
                )}
              </div>
              <span
                className={`rounded-lg px-2 py-1 text-xs ${row.status === "DELIVERED" ? "bg-status-success/10 text-status-success" : row.status === "FAILED" ? "bg-status-danger/10 text-status-danger" : row.status === "UNKNOWN" ? "bg-status-warning/10 text-status-warning" : "bg-primary/10 text-primary"}`}
              >
                {t("status_" + row.status)}
              </span>
            </div>
            <p className="text-xs text-text-secondary">
              {new Date(row.createdAt).toLocaleString(i18n.language)} ·{" "}
              {t("attempts")}: {row.attempts}
            </p>
            {row.code && (
              <p className="text-xs">
                {t("code_" + row.code, {
                  defaultValue: t(
                    "code_" +
                      (row.status === "UNKNOWN"
                        ? "UNKNOWN"
                        : row.status === "CANCELLED"
                          ? "CANCELLED"
                          : "FAILED"),
                  ),
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
      {!rows.length && (
        <p className="rounded-xl border border-dashed border-border-subtle p-8 text-center text-sm text-text-secondary">
          {t("emptyHistory")}
        </p>
      )}
      {!w.preview && (
        <div className="flex justify-end gap-3">
          <button
            className={formStyles.secondary}
            disabled={w.page === 1}
            onClick={() => w.setPage(w.page - 1)}
          >
            {t("previous")}
          </button>
          <span className="self-center text-xs">{w.page}</span>
          <button
            className={formStyles.secondary}
            disabled={!w.data?.hasMore}
            onClick={() => w.setPage(w.page + 1)}
          >
            {t("next")}
          </button>
        </div>
      )}
    </div>
  );
}
