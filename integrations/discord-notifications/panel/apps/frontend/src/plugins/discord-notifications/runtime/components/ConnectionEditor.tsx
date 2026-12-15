import { formStyles } from "@/shared/ui/form/styles";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import type { DiscordWorkspace } from "../hooks/useDiscordWorkspace";
import { useDiscordTranslation } from "../lib/translation";
export function ConnectionEditor({
  workspace: w,
}: {
  workspace: DiscordWorkspace;
}) {
  const { t } = useDiscordTranslation(),
    row = w.connection;
  if (!row) return null;
  return (
    <div className="space-y-5">
      <label className="block space-y-2 text-sm">
        <span>{t("name")}</span>
        <input
          value={row.name}
          maxLength={64}
          onChange={(e) => w.change({ ...row, name: e.target.value })}
          className={formStyles.input}
        />
      </label>
      <label className="block space-y-2 text-sm">
        <span>{t("webhook")}</span>
        <PrivateField kind="secret">
          <input
            value={w.url}
            onChange={(e) => w.setUrl(e.target.value)}
            type="password"
            autoComplete="off"
            maxLength={500}
            placeholder={
              row.hasWebhook
                ? t("webhookSaved")
                : "https://discord.com/api/webhooks/…"
            }
            className={formStyles.input}
          />
        </PrivateField>
        <span className="block text-xs leading-5 text-text-secondary">
          {t("webhookHelp")}
        </span>
      </label>
      <label className="block max-w-sm space-y-2 text-sm">
        <span>{t("language")}</span>
        <select
          value={row.language}
          onChange={(e) =>
            w.change({
              ...row,
              language: e.target.value as typeof row.language,
            })
          }
          className={formStyles.input}
        >
          <option value="en">English</option>
          <option value="pl">Polski</option>
          <option value="de">Deutsch</option>
        </select>
      </label>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t("services")}</legend>
        <p className="text-xs leading-5 text-text-secondary">
          {t("servicesHelp")}
        </p>
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {w.data?.services.map((service) => (
            <label
              key={service.id}
              className="flex items-center gap-3 rounded-xl border border-border-subtle p-3 text-sm"
            >
              <input
                type="checkbox"
                checked={row.serviceIds.includes(service.id)}
                onChange={(e) =>
                  w.change({
                    ...row,
                    serviceIds: e.target.checked
                      ? [...row.serviceIds, service.id]
                      : row.serviceIds.filter((id) => id !== service.id),
                  })
                }
              />
              <span className="min-w-0 break-words">{service.name}</span>
            </label>
          ))}
        </div>
        {!w.data?.services.length && (
          <p className="text-sm text-text-secondary">{t("noServices")}</p>
        )}
      </fieldset>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle p-3">
        <span className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={row.enabled}
            onChange={(e) => w.change({ ...row, enabled: e.target.checked })}
          />
          {t("enable")}
        </span>
        <span
          className={`rounded-md px-2 py-1 text-xs ${row.enabled ? "bg-status-success/10 text-status-success" : "bg-status-danger/10 text-status-danger"}`}
        >
          {t(row.enabled ? "enabled" : "disabled")}
        </span>
      </label>
    </div>
  );
}
