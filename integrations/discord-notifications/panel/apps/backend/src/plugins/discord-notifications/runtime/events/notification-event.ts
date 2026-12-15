import { createHash } from "node:crypto";
import type { DiscordEvent } from "../../contracts/types";
export function notificationEvent(row: {
  id: number;
  content: string;
  createdAt: Date;
}): DiscordEvent | null {
  if (row.content.length > 10000) return null;
  const match = /^tyravex:(schedule|runtime|system):v1:(.*)$/s.exec(
    row.content,
  );
  if (!match) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(match[2]);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  } catch {
    return null;
  }
  const serviceId =
    typeof data.serviceId === "string" &&
    /^[A-Za-z0-9_-]{1,100}$/.test(data.serviceId)
      ? data.serviceId
      : undefined;
  const base = {
    key: "notification:" + row.id,
    occurredAt: row.createdAt.toISOString(),
    serviceId,
  };
  if (match[1] === "system")
    return {
      ...base,
      key: "system:" + createHash("sha256").update(row.content).digest("hex"),
      kind: "system.alert",
      status: "error",
    };
  if (!serviceId) return null;
  if (match[1] === "runtime")
    return {
      ...base,
      kind: "service.failed",
      status: "error",
      action:
        typeof data.kind === "string" && /^[A-Z_]{1,40}$/.test(data.kind)
          ? data.kind
          : "CRASHED",
    };
  const status = data.status;
  if (!["COMPLETED", "FAILED", "SKIPPED", "UNKNOWN"].includes(String(status)))
    return null;
  return {
    ...base,
    kind:
      status === "COMPLETED"
        ? "schedule.completed"
        : status === "FAILED"
          ? "schedule.failed"
          : "schedule.skipped",
    status:
      status === "COMPLETED"
        ? "success"
        : status === "FAILED"
          ? "error"
          : "warning",
    scheduleName:
      typeof data.scheduleName === "string"
        ? data.scheduleName.slice(0, 100)
        : undefined,
    action:
      typeof data.action === "string" && /^[A-Z_]{1,40}$/.test(data.action)
        ? data.action
        : undefined,
  };
}
