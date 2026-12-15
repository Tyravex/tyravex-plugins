import { useState } from "react";
import { ArrowUp, ArrowDown } from "lucide-react";
import { formStyles } from "@/shared/ui/form/styles";
import { InfoTip } from "@/shared/ui/tooltip/InfoTip";
import {
  VARIABLES,
  FIELD_KEYS,
  type MessageTemplate,
} from "../../contracts/types";
import type { DiscordWorkspace } from "../hooks/useDiscordWorkspace";
import { useDiscordTranslation } from "../lib/translation";
type TextKey =
  | "username"
  | "avatarUrl"
  | "content"
  | "title"
  | "description"
  | "thumbnailUrl"
  | "imageUrl"
  | "footer";
const textFields: [TextKey, string, number][] = [
  ["username", "username", 80],
  ["avatarUrl", "avatarUrl", 1024],
  ["content", "content", 1500],
  ["title", "messageTitle", 180],
  ["description", "messageDescription", 2000],
  ["thumbnailUrl", "thumbnailUrl", 1024],
  ["imageUrl", "imageUrl", 1024],
  ["footer", "footer", 512],
];
export function TemplateEditor({
  workspace: w,
  onDefaults,
}: {
  workspace: DiscordWorkspace;
  onDefaults: () => void;
}) {
  const { t } = useDiscordTranslation(),
    row = w.connection;
  const [active, setActive] = useState<TextKey>("description");
  if (!row) return null;
  const set = (change: Partial<MessageTemplate>) =>
    w.change({ ...row, template: { ...row.template, ...change } });
  const move = (index: number, delta: number) => {
    const fields = [...row.template.fields];
    [fields[index], fields[index + delta]] = [
      fields[index + delta],
      fields[index],
    ];
    set({ fields });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t("templates")}</h2>
        <button
          type="button"
          className={formStyles.secondary}
          onClick={onDefaults}
        >
          {t("defaults")}
        </button>
      </div>
      <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          {t("variables")}
          <InfoTip label={t("variables")}>{t("variablesHelp")}</InfoTip>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {VARIABLES.map((variable) => (
            <button
              type="button"
              key={variable}
              className="rounded-lg border border-border-subtle px-2 py-1 font-mono text-[11px] text-primary hover:bg-primary/10"
              onClick={() =>
                set({ [active]: row.template[active] + "{{" + variable + "}}" })
              }
            >
              {variable}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {textFields.map(([key, label, max]) => (
          <label
            key={key}
            className={`block min-w-0 space-y-1.5 text-sm ${["content", "description", "title", "footer"].includes(key) ? "sm:col-span-2" : ""}`}
          >
            <span className="flex items-center justify-between gap-3">
              <span>{t(label)}</span>
              <span className="text-[10px] text-text-secondary">
                {row.template[key].length}/{max}
              </span>
            </span>
            {key === "content" || key === "description" ? (
              <textarea
                rows={key === "description" ? 3 : 2}
                value={row.template[key]}
                maxLength={max}
                onFocus={() => setActive(key)}
                onChange={(e) => set({ [key]: e.target.value })}
                className={formStyles.input}
              />
            ) : (
              <input
                value={row.template[key]}
                maxLength={max}
                onFocus={() => {
                  if (!key.endsWith("Url")) setActive(key);
                }}
                onChange={(e) => set({ [key]: e.target.value })}
                className={formStyles.input}
              />
            )}
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={row.template.automaticColor}
          onChange={(e) => set({ automaticColor: e.target.checked })}
        />
        {t("automaticColor")}
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>{t("color")}</span>
        <input
          type="color"
          disabled={row.template.automaticColor}
          value={row.template.color}
          onChange={(e) => set({ color: e.target.value })}
          className="h-9 w-16 rounded-lg border border-border-subtle bg-background disabled:opacity-40"
        />
      </label>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t("fields")}</legend>
        {FIELD_KEYS.map((key) => (
          <label
            key={key}
            className="mr-3 inline-flex items-center gap-2 text-xs"
          >
            <input
              type="checkbox"
              checked={row.template.fields.includes(key)}
              onChange={(e) =>
                set({
                  fields: e.target.checked
                    ? [...row.template.fields, key]
                    : row.template.fields.filter((value) => value !== key),
                })
              }
            />
            {t("field_" + key)}
          </label>
        ))}
        <ol className="space-y-2">
          {row.template.fields.map((key, index) => (
            <li
              key={key}
              className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle px-3 py-2 text-xs"
            >
              <span>
                {index + 1}. {t("field_" + key)}
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  disabled={index === 0}
                  aria-label={t("up") + ": " + t("field_" + key)}
                  className="rounded p-1 disabled:opacity-30"
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  disabled={index === row.template.fields.length - 1}
                  aria-label={t("down") + ": " + t("field_" + key)}
                  className="rounded p-1 disabled:opacity-30"
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown size={14} />
                </button>
              </span>
            </li>
          ))}
        </ol>
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={row.template.timestamp}
          onChange={(e) => set({ timestamp: e.target.checked })}
        />
        {t("timestamp")}
      </label>
    </div>
  );
}
