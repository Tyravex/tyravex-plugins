import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { DiscordEvent } from '../../contracts/types';
import type { StoredConnection } from '../storage/discord-store';
import { eventAccess } from '../policy/discord-access';

/** Enqueue bounded pages atomically with the feed cursor; delivery rechecks current access. */
export async function enqueueDiscordEvent(
  tx: Prisma.TransactionClient,
  input: DiscordEvent,
) {
  let event = input;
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
  for (;;) {
    const connections: StoredConnection[] = await tx.$queryRaw<
      StoredConnection[]
    >`SELECT * FROM plugin_discord_notifications.connections WHERE enabled=true AND ${event.kind}=ANY(events) AND (${event.serviceId ?? ''}=ANY(service_ids) OR (${event.kind}='system.alert' AND scope='admin')) AND (${cursor}::uuid IS NULL OR id>${cursor}::uuid) AND date_trunc('milliseconds',updated_at)<=${new Date(event.occurredAt)} ORDER BY id LIMIT 100`;
    if (!connections.length) return;
    const budgets = await tx.$queryRaw<
      { connection_id: string; count: bigint }[]
    >`SELECT connection_id,count(*) AS count FROM plugin_discord_notifications.deliveries WHERE connection_id=ANY(${connections.map((connection) => connection.id)}::uuid[]) AND created_at>=now()-interval '1 day' GROUP BY connection_id`;
    const counts = new Map(
      budgets.map((row) => [row.connection_id, Number(row.count)]),
    );
    // Cache only within this event/page and include every connection field used by eventAccess.
    // Never share an authorization decision with another event or a later delivery attempt.
    const access = new Map<string, boolean>();
    const deliveries: {
      id: string;
      connection_id: string;
      connection_version: number;
    }[] = [];
    for (const connection of connections) {
      if ((counts.get(connection.id) ?? 0) >= 500) continue;
      const key = JSON.stringify([
        connection.user_id,
        connection.scope,
        connection.enabled,
        connection.events,
        connection.service_ids,
      ]);
      let allowed = access.get(key);
      if (allowed === undefined) {
        try {
          await eventAccess(tx, connection, event);
          allowed = true;
        } catch (error) {
          if (
            error &&
            typeof error === 'object' &&
            'getStatus' in error &&
            [403, 404].includes(
              (error as { getStatus: () => number }).getStatus(),
            )
          )
            allowed = false;
          else throw error;
        }
        access.set(key, allowed);
      }
      if (allowed)
        deliveries.push({
          id: randomUUID(),
          connection_id: connection.id,
          connection_version: connection.version,
        });
    }
    if (deliveries.length) {
      await tx.$executeRaw`INSERT INTO plugin_discord_notifications.deliveries(id,connection_id,source_key,event,connection_version) SELECT batch.id,batch.connection_id,${event.key},${JSON.stringify(event)}::jsonb,batch.connection_version FROM jsonb_to_recordset(${JSON.stringify(deliveries)}::jsonb) AS batch(id uuid,connection_id uuid,connection_version integer) ON CONFLICT(connection_id,source_key) DO NOTHING`;
    }
    if (connections.length < 100) return;
    cursor = connections.at(-1)!.id;
  }
}
