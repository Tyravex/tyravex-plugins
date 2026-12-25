import {
  FIELD_KEYS,
  VARIABLES,
  type DiscordEvent,
  type Language,
  type MessageTemplate,
} from "./types";
const labels = {
  en: {
    panel: "Tyravex",
    title: "{{service.name}} — {{event.name}}",
    body: "Status: {{event.status}}",
    footer: "Hosting notifications",
    success: "Completed",
    error: "Failed",
    warning: "Warning",
    info: "Information",
    fields: ["Service", "Service ID", "Operation", "Schedule", "Time"],
    events: [
      "Operation completed",
      "Operation failed",
      "Backup completed",
      "Backup failed",
      "Schedule completed",
      "Schedule failed",
      "Schedule skipped",
      "Service failure",
      "System alert",
      "Test message",
    ],
  },
  pl: {
    panel: "Tyravex",
    title: "{{service.name}} — {{event.name}}",
    body: "Status: {{event.status}}",
    footer: "Powiadomienia hostingu",
    success: "Zakończono",
    error: "Błąd",
    warning: "Ostrzeżenie",
    info: "Informacja",
    fields: ["Usługa", "ID usługi", "Operacja", "Harmonogram", "Czas"],
    events: [
      "Operacja zakończona",
      "Operacja nieudana",
      "Kopia gotowa",
      "Kopia nieudana",
      "Harmonogram wykonany",
      "Harmonogram nieudany",
      "Harmonogram pominięty",
      "Awaria usługi",
      "Alert systemowy",
      "Wiadomość testowa",
    ],
  },
  de: {
    panel: "Tyravex",
    title: "{{service.name}} — {{event.name}}",
    body: "Status: {{event.status}}",
    footer: "Hosting-Benachrichtigungen",
    success: "Abgeschlossen",
    error: "Fehlgeschlagen",
    warning: "Warnung",
    info: "Information",
    fields: ["Dienst", "Dienst-ID", "Vorgang", "Zeitplan", "Zeit"],
    events: [
      "Vorgang abgeschlossen",
      "Vorgang fehlgeschlagen",
      "Sicherung abgeschlossen",
      "Sicherung fehlgeschlagen",
      "Zeitplan ausgeführt",
      "Zeitplan fehlgeschlagen",
      "Zeitplan übersprungen",
      "Dienstausfall",
      "Systemwarnung",
      "Testnachricht",
    ],
  },
};
const kinds = [
  "operation.completed",
  "operation.failed",
  "backup.completed",
  "backup.failed",
  "schedule.completed",
  "schedule.failed",
  "schedule.skipped",
  "service.failed",
  "system.alert",
  "test",
];
export function defaultTemplate(language: Language): MessageTemplate {
  const l = labels[language];
  return {
    username: "{{panel.name}}",
    avatarUrl: "",
    content: "",
    title: l.title,
    description: l.body,
    color: "#818cf8",
    automaticColor: true,
    thumbnailUrl: "",
    imageUrl: "",
    footer: l.footer,
    fields: ["service.id", "event.action", "event.time"],
    timestamp: true,
  };
}
export function imageUrl(value: string) {
  if (!value) return true;
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      u.hostname.includes(".") &&
      !/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
        u.hostname,
      ) &&
      !u.hostname.startsWith("[")
    );
  } catch {
    return false;
  }
}
export function validateTemplate(value: unknown): value is MessageTemplate {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const t = value as MessageTemplate;
  const limits = {
    username: 80,
    avatarUrl: 1024,
    content: 1500,
    title: 180,
    description: 2000,
    color: 7,
    thumbnailUrl: 1024,
    imageUrl: 1024,
    footer: 512,
  };
  if (
    Object.keys(t).some(
      (key) =>
        ![
          ...Object.keys(limits),
          "automaticColor",
          "timestamp",
          "fields",
        ].includes(key),
    )
  )
    return false;
  for (const [key, max] of Object.entries(limits)) {
    const text = t[key as keyof typeof limits];
    if (
      typeof text !== "string" ||
      text.length > max ||
      // eslint-disable-next-line no-control-regex -- Template input must not contain control bytes.
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)
    )
      return false;
    for (const match of text.matchAll(/\{\{([^{}]*)\}\}/g))
      if (!(VARIABLES as readonly string[]).includes(match[1])) return false;
    if (text.replace(/\{\{[^{}]*\}\}/g, "").includes("{{")) return false;
  }
  return (
    !!t.username.trim() &&
    !!t.title.trim() &&
    /^#[a-f0-9]{6}$/i.test(t.color) &&
    typeof t.automaticColor === "boolean" &&
    typeof t.timestamp === "boolean" &&
    ["avatarUrl", "thumbnailUrl", "imageUrl"].every((key) =>
      imageUrl(t[key as "avatarUrl"]),
    ) &&
    Array.isArray(t.fields) &&
    t.fields.length <= FIELD_KEYS.length &&
    new Set(t.fields).size === t.fields.length &&
    t.fields.every((key) => (FIELD_KEYS as readonly string[]).includes(key))
  );
}
// Values are a fixed public projection. Templates cannot access objects, secrets or executable expressions.
export function renderMessage(
  template: MessageTemplate,
  event: DiscordEvent,
  language: Language,
  panelName = "Tyravex",
) {
  if (!validateTemplate(template)) throw Error("TEMPLATE_INVALID");
  const l = labels[language];
  const safe = (s: string) =>
    s.replace(/[\\`*_~|<>@]/g, (character) => "\\" + character).slice(0, 200);
  const values: Record<string, string> = {
    "panel.name": safe(panelName),
    "service.name": safe(event.serviceName ?? panelName),
    "service.id": event.serviceId ?? "—",
    "event.name": l.events[kinds.indexOf(event.kind)] ?? l.events[9],
    "event.status": l[event.status],
    "event.action": event.action ?? "—",
    "schedule.name": safe(event.scheduleName ?? "—"),
    "event.time":
      new Date(event.occurredAt).toLocaleString(language, { timeZone: "UTC" }) +
      " UTC",
  };
  const fill = (text: string, max: number) =>
    text
      .replace(/\{\{([^{}]+)\}\}/g, (_, key: string) => values[key] ?? "")
      .slice(0, max);
  const color = template.automaticColor
    ? { success: 0x34d399, error: 0xef4444, warning: 0xfacc15, info: 0x818cf8 }[
        event.status
      ]
    : parseInt(template.color.slice(1), 16);
  const embed = {
    title: fill(template.title, 256),
    description: fill(template.description, 2500),
    color,
    fields: template.fields.map((key) => ({
      name: l.fields[FIELD_KEYS.indexOf(key)],
      value: values[key] || "—",
      inline: true,
    })),
    footer: { text: fill(template.footer, 512) },
    ...(template.timestamp ? { timestamp: event.occurredAt } : {}),
    ...(template.thumbnailUrl
      ? { thumbnail: { url: template.thumbnailUrl } }
      : {}),
    ...(template.imageUrl ? { image: { url: template.imageUrl } } : {}),
  };
  return {
    username: fill(template.username, 80).replace(/[\\@]/g, ""),
    ...(template.avatarUrl ? { avatar_url: template.avatarUrl } : {}),
    content: fill(template.content, 2000),
    allowed_mentions: { parse: [] as string[] },
    embeds: [embed],
  };
}
export function sampleEvent(
  kind: DiscordEvent["kind"] = "schedule.completed",
): DiscordEvent {
  const status =
    kind.includes("failed") || kind === "system.alert"
      ? "error"
      : kind.endsWith("skipped")
        ? "warning"
        : kind === "test"
          ? "info"
          : "success";
  return {
    key: "preview",
    kind,
    status,
    serviceId: "example-service-01",
    serviceName: "Minecraft Demo",
    scheduleName: "Daily backup",
    action: "BACKUP",
    occurredAt: "2026-12-15T12:00:00.000Z",
  };
}
