import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { EVENTS } from "../../contracts/types";
import type { DiscordWorkspace } from "../hooks/useDiscordWorkspace";
import { useDiscordTranslation } from "../lib/translation";
export function EventSelector({
  workspace: w,
}: {
  workspace: DiscordWorkspace;
}) {
  const { t } = useDiscordTranslation(),
    row = w.connection;
  if (!row) return null;
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 font-semibold">{t("chooseEvents")}</legend>
      <p className="text-xs leading-5 text-text-secondary">{t("eventHelp")}</p>
      {EVENTS.filter(
        (key) => row.scope === "admin" || key !== "system.alert",
      ).map((key) => {
        const error = key.endsWith("failed") || key === "system.alert",
          warning = key.endsWith("skipped"),
          Icon = error ? XCircle : warning ? AlertTriangle : CheckCircle2;
        return (
          <label
            key={key}
            className="flex items-center gap-3 rounded-xl border border-border-subtle p-3 text-sm"
          >
            <input
              type="checkbox"
              checked={row.events.includes(key)}
              onChange={(e) =>
                w.change({
                  ...row,
                  events: e.target.checked
                    ? [...row.events, key]
                    : row.events.filter((value) => value !== key),
                })
              }
            />
            <Icon
              size={17}
              className={
                error
                  ? "text-status-danger"
                  : warning
                    ? "text-status-warning"
                    : "text-status-success"
              }
              aria-hidden="true"
            />
            <span>{t("event_" + key)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
