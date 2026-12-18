import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DiscordStore, type StoredConnection } from '../storage/discord-store';
import type { Prisma } from '@prisma/client';
import type { DiscordEvent } from '../../contracts/types';
import { eventAccess } from '../policy/discord-access';
import { notificationEvent } from './notification-event';
import { preserveDiscordOptIn } from './discord-preferences';
@Injectable()
export class DiscordFeed {
  constructor(private readonly store: DiscordStore) {}
  private async enqueue(tx: Prisma.TransactionClient, event: DiscordEvent) {
    if (event.serviceId) {
      const service = await tx.service.findUnique({
        where: { id: event.serviceId },
        select: { name: true },
      });
      if (!service) return;
      event = { ...event, serviceName: service.name.slice(0, 200) };
    }
    const fresh =
      await tx.$executeRaw`INSERT INTO plugin_discord_notifications.seen(source_key) VALUES (${event.key}) ON CONFLICT DO NOTHING`;
    if (!fresh) return;
    let cursor: string | null = null;
    // Page through every matching connection; a fixed recipient cap would lose events.
    for (;;) {
      const connections: StoredConnection[] = await tx.$queryRaw<
        StoredConnection[]
      >`SELECT * FROM plugin_discord_notifications.connections WHERE enabled=true AND ${event.kind}=ANY(events) AND (${event.serviceId ?? ''}=ANY(service_ids) OR (${event.kind}='system.alert' AND scope='admin')) AND (${cursor}::uuid IS NULL OR id>${cursor}::uuid) AND date_trunc('milliseconds',updated_at)<=${new Date(event.occurredAt)} ORDER BY id LIMIT 100`;
      for (const connection of connections) {
        try {
          await eventAccess(tx, connection, event);
        } catch (error) {
          if (
            error &&
            typeof error === 'object' &&
            'getStatus' in error &&
            [403, 404].includes(
              (error as { getStatus: () => number }).getStatus(),
            )
          )
            continue;
          throw error;
        }
        const budget = await tx.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) FROM plugin_discord_notifications.deliveries WHERE connection_id=${connection.id}::uuid AND created_at>=now()-interval '1 day'`;
        if (Number(budget[0]?.count) >= 500) continue;
        await tx.$executeRaw`INSERT INTO plugin_discord_notifications.deliveries(id,connection_id,source_key,event,connection_version) VALUES (${randomUUID()}::uuid,${connection.id}::uuid,${event.key},${JSON.stringify(event)}::jsonb,${connection.version}) ON CONFLICT(connection_id,source_key) DO NOTHING`;
      }
      if (connections.length < 100) break;
      cursor = connections.at(-1)!.id;
    }
  }
  async ingest() {
    if (!(await this.store.enabled())) return;
    await this.store.transaction(async (tx) => {
      const lock = await tx.$queryRaw<
        { locked: boolean }[]
      >`SELECT pg_try_advisory_xact_lock(847216,1) AS locked`;
      if (!lock[0]?.locked) return;
      // Upgrade only legacy consent missing an explicit preference, in bounded batches owned by this plugin.
      const legacyOwners = await tx.$queryRaw<
        { user_id: number; scope: 'personal' | 'admin' }[]
      >`SELECT DISTINCT c.user_id,c.scope FROM plugin_discord_notifications.connections c
        LEFT JOIN public."NotificationPreference" p ON p."userId"=c.user_id AND p."scopeKey"=CASE WHEN c.scope='admin' THEN 'administrative' ELSE 'account' END
        WHERE c.enabled=true AND NOT COALESCE((p.value->'channels') ? 'discord',false)
        ORDER BY c.user_id,c.scope LIMIT 100`;
      for (const owner of legacyOwners)
        await preserveDiscordOptIn(
          tx,
          owner.user_id,
          owner.scope === 'admin' ? 'administrative' : 'account',
        );
      const state = (
        await tx.$queryRaw<
          { notification_cursor: number; installed_at: Date }[]
        >`SELECT * FROM plugin_discord_notifications.feed_state WHERE id=1 FOR UPDATE`
      )[0];
      if (!state) return;
      const notifications = await tx.notification.findMany({
        where: { id: { gt: state.notification_cursor } },
        orderBy: { id: 'asc' },
        take: 25,
        select: {
          id: true,
          userId: true,
          content: true,
          createdAt: true,
          audience: true,
          category: true,
          severity: true,
          resourceType: true,
          resourceId: true,
          resourceName: true,
          eventKey: true,
          isTest: true,
          testChannel: true,
          incidentId: true,
          sourceRevision: true,
        },
      });
      for (const row of notifications) {
        if (row.createdAt.getTime() < Date.now() - 86400000) continue;
        const event = notificationEvent(row);
        if (event) await this.enqueue(tx, event);
      }
      if (notifications.length)
        await tx.$executeRaw`UPDATE plugin_discord_notifications.feed_state SET notification_cursor=${notifications.at(-1)!.id} WHERE id=1`;
      // Reminders update an existing notification ID. Read only new revisions, using the
      // existing plugin receipt table; old inbox messages are never replayed on installation.
      const reminders = await tx.$queryRaw<
        Parameters<typeof notificationEvent>[0][]
      >`
        SELECT n.* FROM public."Notification" n
        WHERE n."audience"='ADMIN' AND n."incidentId" IS NOT NULL AND n."sourceRevision" IS NOT NULL
          AND n."deliveryRevision">1 AND n."supersededById" IS NULL AND n."resolvedAt" IS NULL
          AND n."lastOccurredAt">=GREATEST(${state.installed_at},now()-interval '1 day')
          AND NOT EXISTS(SELECT 1 FROM plugin_discord_notifications.seen s WHERE s.source_key='system:incident:'||n."incidentId"||':'||n."sourceRevision"::text)
        ORDER BY n."lastOccurredAt",n.id LIMIT 25`;
      for (const row of reminders) {
        const event = notificationEvent(row);
        if (event) await this.enqueue(tx, event);
      }
      // Read only public operation metadata, using existing status/creation and expiry indexes.
      const jobs = await tx.$queryRaw<
        {
          id: string;
          type: string;
          status: string;
          serviceId: string;
          finishedAt: Date;
        }[]
      >`SELECT id,type,status,"serviceId","finishedAt" FROM public."Job" j WHERE status IN ('COMPLETED','FAILED') AND "serviceId" IS NOT NULL AND "finishedAt">=GREATEST(${state.installed_at},now()-interval '1 day') AND "createdAt">=now()-interval '7 days' AND NOT EXISTS(SELECT 1 FROM plugin_discord_notifications.seen s WHERE s.source_key='job:'||j.id||':'||j.status::text) ORDER BY "finishedAt",id LIMIT 25`;
      for (const job of jobs)
        await this.enqueue(tx, {
          key: `job:${job.id}:${job.status}`,
          kind:
            job.type === 'BACKUP'
              ? job.status === 'COMPLETED'
                ? 'backup.completed'
                : 'backup.failed'
              : job.status === 'COMPLETED'
                ? 'operation.completed'
                : 'operation.failed',
          status: job.status === 'COMPLETED' ? 'success' : 'error',
          serviceId: job.serviceId,
          action: job.type,
          occurredAt: job.finishedAt.toISOString(),
        });
      const backups = await tx.$queryRaw<
        {
          id: string;
          serviceId: string;
          operation: string;
          status: string;
          finishedAt: Date;
        }[]
      >`SELECT id,"serviceId",operation,status,"finishedAt" FROM public."ServiceWorkspaceOperation" w WHERE "expiresAt">=now()-interval '1 day' AND operation IN ('backup.create','backup.restore') AND status IN ('SUCCEEDED','FAILED') AND "finishedAt">=GREATEST(${state.installed_at},now()-interval '1 day') AND NOT EXISTS(SELECT 1 FROM plugin_discord_notifications.seen s WHERE s.source_key='workspace:'||w.id||':'||w.status) ORDER BY "expiresAt",id LIMIT 25`;
      for (const backup of backups)
        await this.enqueue(tx, {
          key: `workspace:${backup.id}:${backup.status}`,
          kind:
            backup.status === 'SUCCEEDED'
              ? 'backup.completed'
              : 'backup.failed',
          status: backup.status === 'SUCCEEDED' ? 'success' : 'error',
          serviceId: backup.serviceId,
          action: backup.operation === 'backup.restore' ? 'RESTORE' : 'BACKUP',
          occurredAt: backup.finishedAt.toISOString(),
        });
      await tx.$executeRaw`DELETE FROM plugin_discord_notifications.seen WHERE source_key IN (SELECT source_key FROM plugin_discord_notifications.seen WHERE created_at<now()-interval '3 days' LIMIT 1000)`;
      await tx.$executeRaw`DELETE FROM plugin_discord_notifications.deliveries WHERE id IN (SELECT id FROM plugin_discord_notifications.deliveries WHERE created_at<now()-interval '30 days' AND status NOT IN ('PENDING','SENDING') LIMIT 1000)`;
    });
  }
}
