import { createHash } from 'node:crypto';
import {
  normalizeNotificationMetadata,
  type NotificationMetadata,
} from '@shared/types';
import type { DiscordEvent } from '../../contracts/types';
export function notificationEvent(
  row: Partial<Record<keyof NotificationMetadata, unknown>> & {
    id: number;
    content: string;
    createdAt: Date;
    userId?: number;
    isTest?: boolean;
    testChannel?: string | null;
    incidentId?: string | null;
    sourceRevision?: number | null;
  },
): DiscordEvent | null {
  if (
    row.content.length > 10000 ||
    (row.isTest && row.testChannel !== 'discord')
  )
    return null;
  const match = /^tyravex:(schedule|runtime|system):v1:(.*)$/s.exec(
    row.content,
  );
  if (!match) return null;
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(match[2]);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return null;
    data = parsed as Record<string, unknown>;
  } catch {
    return null;
  }
  const serviceId =
    typeof data.serviceId === 'string' &&
    /^[A-Za-z0-9_-]{1,100}$/.test(data.serviceId)
      ? data.serviceId
      : undefined;
  const metadata = normalizeNotificationMetadata(row);
  if (match[1] === 'system') metadata.audience = 'ADMIN';
  const base = {
    key: 'notification:' + row.id,
    occurredAt: row.createdAt.toISOString(),
    serviceId,
    notification: metadata,
    ...(row.incidentId && row.sourceRevision
      ? { incidentId: row.incidentId, sourceRevision: row.sourceRevision }
      : {}),
  };
  if (match[1] === 'system') {
    // A diagnostic test is addressed to its initiator, never every administrator webhook.
    if (data.event === 'SYSTEM_ALERT_TEST' && !row.userId) return null;
    return {
      ...base,
      key:
        row.incidentId && row.sourceRevision
          ? `system:incident:${row.incidentId}:${row.sourceRevision}`
          : 'system:' + createHash('sha256').update(row.content).digest('hex'),
      kind: 'system.alert',
      // Preserve the critical metadata while using the existing Discord error presentation.
      status: metadata.severity === 'critical' ? 'error' : metadata.severity,
      ...(data.event === 'SYSTEM_ALERT_TEST'
        ? { recipientUserId: row.userId }
        : {}),
    };
  }
  if (!serviceId) return null;
  if (match[1] === 'runtime')
    return {
      ...base,
      kind: 'service.failed',
      status: 'error',
      action:
        typeof data.kind === 'string' && /^[A-Z_]{1,40}$/.test(data.kind)
          ? data.kind
          : 'CRASHED',
    };
  const status = data.status;
  if (
    typeof status !== 'string' ||
    !['COMPLETED', 'FAILED', 'SKIPPED', 'UNKNOWN'].includes(status)
  )
    return null;
  return {
    ...base,
    kind:
      status === 'COMPLETED'
        ? 'schedule.completed'
        : status === 'FAILED'
          ? 'schedule.failed'
          : 'schedule.skipped',
    status:
      status === 'COMPLETED'
        ? 'success'
        : status === 'FAILED'
          ? 'error'
          : 'warning',
    scheduleName:
      typeof data.scheduleName === 'string'
        ? data.scheduleName.slice(0, 100)
        : undefined,
    action:
      typeof data.action === 'string' && /^[A-Z_]{1,40}$/.test(data.action)
        ? data.action
        : undefined,
  };
}
