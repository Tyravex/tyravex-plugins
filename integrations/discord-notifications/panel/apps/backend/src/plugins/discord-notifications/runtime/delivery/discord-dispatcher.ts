import { Injectable } from '@nestjs/common';
import { decryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import {
  DiscordStore,
  type StoredConnection,
  type StoredDelivery,
} from '../storage/discord-store';
import { eventAccess } from '../policy/discord-access';
import { renderMessage } from '../../contracts/template';
import { DiscordTransport, type TransportResult } from './discord-transport';
@Injectable()
export class DiscordDispatcher {
  constructor(
    private readonly store: DiscordStore,
    private readonly transport: DiscordTransport,
  ) {}
  async deliverOne() {
    if (!(await this.store.enabled())) return;
    const claimed = await this.store.transaction(async (tx) => {
      const lock = await tx.$queryRaw<
        { locked: boolean }[]
      >`SELECT pg_try_advisory_xact_lock(847216,2) AS locked`;
      if (!lock[0]?.locked) return null;
      await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='UNKNOWN',code='WORKER_INTERRUPTED',finished_at=now() WHERE status='SENDING' AND due_at<now()`;
      const row = (
        await tx.$queryRaw<
          StoredDelivery[]
        >`SELECT * FROM plugin_discord_notifications.deliveries d WHERE status='PENDING' AND due_at<=now() AND NOT EXISTS(SELECT 1 FROM plugin_discord_notifications.deliveries active WHERE active.connection_id=d.connection_id AND active.status='SENDING') ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`
      )[0];
      if (!row) return null;
      await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='SENDING',attempts=attempts+1,due_at=now()+interval '30 seconds' WHERE id=${row.id}::uuid`;
      return row.id;
    });
    if (!claimed) return;
    await this.store.transaction(async (tx) => {
      const selected = (
        await tx.$queryRaw<
          StoredDelivery[]
        >`SELECT * FROM plugin_discord_notifications.deliveries WHERE id=${claimed}::uuid AND status='SENDING'`
      )[0];
      if (!selected) return;
      // Use the same connection-before-delivery lock order as configuration edits.
      const connection = (
        await tx.$queryRaw<
          StoredConnection[]
        >`SELECT * FROM plugin_discord_notifications.connections WHERE id=${selected.connection_id}::uuid FOR SHARE`
      )[0];
      const row = (
        await tx.$queryRaw<
          StoredDelivery[]
        >`SELECT * FROM plugin_discord_notifications.deliveries WHERE id=${claimed}::uuid AND status='SENDING' FOR UPDATE`
      )[0];
      if (!row) return;
      if (connection && row.connection_version !== connection.version) {
        await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='CANCELLED',code='CONFIGURATION_CHANGED',finished_at=now() WHERE id=${claimed}::uuid`;
        return;
      }
      let result: TransportResult;
      try {
        if (!connection?.enabled) throw Error('disabled');
        await eventAccess(tx, connection, row.event);
      } catch {
        await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='CANCELLED',code='ACCESS_REVOKED',finished_at=now() WHERE id=${claimed}::uuid`;
        return;
      }
      try {
        const branding = await tx.panelBrandingSettings.findUnique({
          where: { id: 1 },
          select: { panelName: true },
        });
        const url = decryptSecuritySecret(
          connection.encrypted_url,
          `discord-webhook:${connection.id}`,
        );
        result = await this.transport.send(
          url,
          renderMessage(
            connection.template,
            row.event,
            connection.language,
            branding?.panelName ?? 'Tyravex',
          ),
        );
      } catch {
        result = { status: 'FAILED', code: 'CONFIGURATION_INVALID' };
      }
      if (result.status === 'PENDING' && row.attempts >= 5)
        result = { status: 'FAILED', code: 'RATE_LIMIT_EXHAUSTED' };
      if (result.status === 'PENDING')
        await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='PENDING',code=${result.code},due_at=now()+make_interval(secs=>${result.retrySeconds ?? 60}::double precision) WHERE id=${claimed}::uuid`;
      else
        await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status=${result.status},code=${result.code},finished_at=now() WHERE id=${claimed}::uuid`;
    });
  }
}
