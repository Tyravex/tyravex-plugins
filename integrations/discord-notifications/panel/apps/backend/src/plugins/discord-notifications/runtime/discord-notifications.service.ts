import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { encryptSecuritySecret } from '@/infrastructure/security/secret-vault';
import { userJobServiceScope } from '@/modules/jobs/job-public-projection';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import {
  DiscordStore,
  projectConnection,
  projectDelivery,
  type StoredConnection,
  type StoredDelivery,
} from './storage/discord-store';
import {
  accountPermissions,
  connectionAccess,
  managesAdmin,
} from './policy/discord-access';
import { connectionInput, uuid, webhookUrl } from './policy/discord-input';
import { sampleEvent } from '../contracts/template';
import { PLUGIN_ID, type PluginState } from '../contracts/types';
import { preserveDiscordOptIn } from './events/discord-preferences';
@Injectable()
export class DiscordNotificationsService {
  constructor(
    readonly store: DiscordStore,
    private readonly limits: RegistrationRateLimitStore,
  ) {}
  async availability(actor: number) {
    const permissions = await accountPermissions(this.store.prisma, actor);
    return {
      available: await this.store.enabled(),
      canManageAdmin: managesAdmin(permissions),
    };
  }
  async state(
    actor: number,
    scope: unknown,
    page: unknown = 1,
  ): Promise<PluginState> {
    if (scope !== undefined && scope !== 'personal' && scope !== 'admin')
      throw new BadRequestException('DISCORD_INPUT_INVALID');
    const parsedPage = Number(page);
    if (
      !Number.isSafeInteger(parsedPage) ||
      parsedPage < 1 ||
      parsedPage > 1000
    )
      throw new BadRequestException('DISCORD_INPUT_INVALID');
    const permissions = await accountPermissions(this.store.prisma, actor),
      admin = managesAdmin(permissions);
    if (scope === 'admin' && !admin)
      throw new ForbiddenException('DISCORD_ACCESS_DENIED');
    if (!(await this.store.enabled()))
      return {
        available: false,
        canManageAdmin: admin,
        connections: [],
        services: [],
        history: [],
        hasMore: false,
      };
    return this.store.transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        StoredConnection[]
      >`SELECT * FROM plugin_discord_notifications.connections WHERE scope=${scope === 'admin' ? 'admin' : 'personal'} AND (${scope === 'admin'}=true OR user_id=${actor}) ORDER BY created_at DESC LIMIT 20`;
      const history = await tx.$queryRaw<
        StoredDelivery[]
      >`SELECT d.*,c.name AS connection_name FROM plugin_discord_notifications.deliveries d JOIN plugin_discord_notifications.connections c ON c.id=d.connection_id WHERE c.scope=${scope === 'admin' ? 'admin' : 'personal'} AND (${scope === 'admin'}=true OR c.user_id=${actor}) ORDER BY d.created_at DESC,d.id DESC LIMIT 26 OFFSET ${(parsedPage - 1) * 25}`;
      const services = await tx.service.findMany({
        where:
          scope === 'admin' && permissions.has('service:read:any')
            ? {}
            : userJobServiceScope(actor),
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
        take: 200,
      });
      return {
        available: true,
        canManageAdmin: admin,
        connections: rows.map(projectConnection),
        services,
        history: history.slice(0, 25).map(projectDelivery),
        hasMore: history.length > 25,
      };
    });
  }
  async save(actor: number, input: unknown, id?: string) {
    if (id && !uuid(id)) throw new BadRequestException('DISCORD_INPUT_INVALID');
    const value = connectionInput(input),
      target = id ?? randomUUID();
    return this.store.transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(847215,${actor})::text`;
      if (value.scope === 'admin')
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(847215,0)::text`;
      const previous = id
        ? (
            await tx.$queryRaw<
              StoredConnection[]
            >`SELECT * FROM plugin_discord_notifications.connections WHERE id=${id}::uuid FOR UPDATE`
          )[0]
        : null;
      if (id && !previous)
        throw new NotFoundException('DISCORD_CONNECTION_NOT_FOUND');
      const permissions = previous
        ? await connectionAccess(tx, actor, previous)
        : await accountPermissions(tx, actor);
      if (value.scope === 'admin' && !managesAdmin(permissions))
        throw new ForbiddenException('DISCORD_ACCESS_DENIED');
      if (
        previous &&
        (previous.scope !== value.scope || previous.version !== value.version)
      )
        throw new ConflictException('DISCORD_VERSION_CONFLICT');
      if (!previous && value.version !== 0)
        throw new ConflictException('DISCORD_VERSION_CONFLICT');
      for (const serviceId of value.serviceIds)
        await resolveServiceAccess(
          tx,
          actor,
          serviceId,
          'service:view',
          value.scope === 'admin' && permissions.has('service:read:any'),
        );
      if (!previous) {
        const count = await tx.$queryRaw<
          { count: bigint }[]
        >`SELECT count(*) FROM plugin_discord_notifications.connections WHERE (scope='admin' AND ${value.scope === 'admin'}=true) OR (scope='personal' AND ${value.scope === 'personal'}=true AND user_id=${actor})`;
        if (Number(count[0]?.count) >= (value.scope === 'admin' ? 10 : 5))
          throw new ConflictException('DISCORD_CONNECTION_LIMIT');
      }
      const encrypted = value.webhookUrl
        ? encryptSecuritySecret(
            webhookUrl(value.webhookUrl),
            `discord-webhook:${target}`,
          )
        : previous?.encrypted_url;
      if (!encrypted) throw new BadRequestException('DISCORD_URL_INVALID');
      if (value.enabled)
        await preserveDiscordOptIn(
          tx,
          previous?.user_id ?? actor,
          value.scope === 'admin' ? 'administrative' : 'account',
        );
      const template = JSON.stringify(value.template);
      if (previous)
        await tx.$executeRaw`UPDATE plugin_discord_notifications.connections SET name=${value.name.trim()},enabled=${value.enabled},language=${value.language},service_ids=${value.serviceIds}::text[],events=${value.events}::text[],template=${template}::jsonb,encrypted_url=${encrypted},version=version+1,updated_at=now() WHERE id=${target}::uuid`;
      else
        await tx.$executeRaw`INSERT INTO plugin_discord_notifications.connections(id,user_id,name,scope,enabled,language,service_ids,events,template,encrypted_url) VALUES (${target}::uuid,${actor},${value.name.trim()},${value.scope},${value.enabled},${value.language},${value.serviceIds}::text[],${value.events}::text[],${template}::jsonb,${encrypted})`;
      // Pending deliveries must not silently move to a newly configured destination or template.
      await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='CANCELLED',code='CONFIGURATION_CHANGED',finished_at=now() WHERE connection_id=${target}::uuid AND status='PENDING'`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'PLUGIN_CONFIGURATION_UPDATED',
          targetType: 'PLUGIN',
          targetId: PLUGIN_ID,
          metadata: { connectionId: target, scope: value.scope },
        },
      });
      const row = (
        await tx.$queryRaw<
          StoredConnection[]
        >`SELECT * FROM plugin_discord_notifications.connections WHERE id=${target}::uuid`
      )[0];
      return projectConnection(row);
    });
  }
  async remove(actor: number, id: string) {
    if (!uuid(id)) throw new BadRequestException('DISCORD_INPUT_INVALID');
    return this.store.transaction(async (tx) => {
      const row = (
        await tx.$queryRaw<
          StoredConnection[]
        >`SELECT * FROM plugin_discord_notifications.connections WHERE id=${id}::uuid FOR UPDATE`
      )[0];
      if (!row) throw new NotFoundException();
      await connectionAccess(tx, actor, row);
      await tx.$executeRaw`DELETE FROM plugin_discord_notifications.connections WHERE id=${id}::uuid`;
      await tx.adminAuditLog.create({
        data: {
          actorId: actor,
          action: 'PLUGIN_CONFIGURATION_UPDATED',
          targetType: 'PLUGIN',
          targetId: PLUGIN_ID,
          metadata: { removedConnectionId: id },
        },
      });
      return { removed: true };
    });
  }
  async test(actor: number, id: string, input: unknown) {
    if (
      !uuid(id) ||
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      Object.keys(input).length !== 1 ||
      (input as { confirm?: unknown }).confirm !== true
    )
      throw new BadRequestException('DISCORD_TEST_CONFIRMATION_REQUIRED');
    if (
      !(
        await this.limits.consumeBucket(
          'discord-webhook-test',
          String(actor),
          5,
          900,
        )
      ).allowed
    )
      throw new BadRequestException('DISCORD_RATE_LIMITED');
    return this.store.transaction(async (tx) => {
      const row = (
        await tx.$queryRaw<
          StoredConnection[]
        >`SELECT * FROM plugin_discord_notifications.connections WHERE id=${id}::uuid FOR UPDATE`
      )[0];
      if (!row) throw new NotFoundException();
      await connectionAccess(tx, actor, row);
      if (!row.enabled)
        throw new ConflictException('DISCORD_CONNECTION_DISABLED');
      const event = {
        ...sampleEvent('test'),
        key: 'test:' + randomUUID(),
        occurredAt: new Date().toISOString(),
      };
      const deliveryId = randomUUID();
      await tx.$executeRaw`INSERT INTO plugin_discord_notifications.deliveries(id,connection_id,source_key,event,connection_version) VALUES (${deliveryId}::uuid,${id}::uuid,${event.key},${JSON.stringify(event)}::jsonb,${row.version})`;
      return { queued: true, id: deliveryId };
    });
  }
}
