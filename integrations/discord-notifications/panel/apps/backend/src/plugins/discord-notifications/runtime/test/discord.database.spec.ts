import { enqueueDiscordEvent } from '../events/discord-enqueue';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';
import { RegistrationRateLimitStore } from '@/modules/auth/registration-rate-limit.store';
import { discordDefinition } from '../../definition';
import { PLUGIN_ID } from '../../contracts/types';
import { defaultTemplate } from '../../contracts/template';
import { DiscordStore } from '../storage/discord-store';
import { DiscordNotificationsService } from '../discord-notifications.service';
import { DiscordDispatcher } from '../delivery/discord-dispatcher';
import { DiscordFeed } from '../events/discord-feed';
import { DiscordTransport } from '../delivery/discord-transport';

const url = requireIntegrationDatabase();
describe('Discord lifecycle and durable delivery on isolated PostgreSQL', () => {
  const beforeUrl = process.env.DATABASE_URL,
    beforeKey = process.env.PANEL_SECURITY_KEY;
  const prefix = 'discord_' + randomUUID().replaceAll('-', '').slice(0, 12);
  let db: PrismaService,
    store: DiscordStore,
    api: DiscordNotificationsService,
    installer: FunctionalPluginInstallerService,
    lifecycle: PluginLifecycleService;
  let owner: number,
    other: number,
    service: string,
    category: string,
    role: string,
    ownerRole: string;
  let ownsSchema = false,
    createdOwner = false,
    hadPermission = false,
    ownerHadPermission = false;
  const webhook =
    'https://discord.com/api/webhooks/123456789012345678/' + 'test'.repeat(17);
  const send = jest.fn();
  const transport = { send } as unknown as DiscordTransport;
  const input = () => ({
    name: 'Test webhook',
    scope: 'personal',
    enabled: true,
    language: 'en',
    serviceIds: [service],
    events: ['schedule.completed', 'schedule.failed', 'operation.completed'],
    template: defaultTemplate('en'),
    version: 0,
    webhookUrl: webhook,
  });
  const create = () => api.save(owner, input());
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.PANEL_SECURITY_KEY = randomBytes(32).toString('base64');
    db = new PrismaService();
    await db.$connect();
    store = new DiscordStore(db);
    const [present] = await db.$queryRaw<
      { present: boolean }[]
    >`SELECT to_regnamespace('plugin_discord_notifications') IS NOT NULL AS present`;
    if (
      present.present ||
      (await db.plugin.findUnique({ where: { id: PLUGIN_ID } }))
    )
      throw Error('Discord test namespace already exists');
    ownsSchema = true;
    const existing = await db.role.findUnique({
      where: { name: 'Owner' },
      include: { permissions: true },
    });
    createdOwner = !existing;
    ownerRole =
      existing?.id ?? (await db.role.create({ data: { name: 'Owner' } })).id;
    hadPermission = !!(await db.permission.findUnique({
      where: { name: 'discord:manage' },
    }));
    ownerHadPermission = !!existing?.permissions.some(
      (p) => p.name === 'discord:manage',
    );
    owner = (
      await db.user.create({
        data: {
          username: prefix,
          email: prefix + '@example.invalid',
          password: 'fixture-only',
          isActive: true,
        },
      })
    ).id;
    other = (
      await db.user.create({
        data: {
          username: prefix + '_other',
          email: prefix + '_other@example.invalid',
          password: 'fixture-only',
          isActive: true,
        },
      })
    ).id;
    category = (
      await db.serviceCategory.create({ data: { name: prefix, key: prefix } })
    ).id;
    service = (
      await db.service.create({
        data: {
          name: 'Discord fixture service',
          userId: owner,
          categoryId: category,
        },
      })
    ).id;
    role = (
      await db.role.create({
        data: {
          name: prefix + '_staff',
          permissions: {
            connectOrCreate: {
              where: { name: 'system:read' },
              create: { name: 'system:read' },
            },
          },
        },
      })
    ).id;
    api = new DiscordNotificationsService(store, {
      consumeBucket: () => Promise.resolve({ allowed: true }),
    } as unknown as RegistrationRateLimitStore);
    installer = new FunctionalPluginInstallerService(db);
    lifecycle = new PluginLifecycleService(db);
    expect((await api.state(owner, 'personal')).available).toBe(false);
    const [stillAbsent] = await db.$queryRaw<
      { present: boolean }[]
    >`SELECT to_regnamespace('plugin_discord_notifications') IS NOT NULL AS present`;
    expect(stillAbsent.present).toBe(false);
    await installer.install(PLUGIN_ID, owner, PLUGIN_ID);
  }, 30000);
  beforeEach(async () => {
    await db.plugin.update({
      where: { id: PLUGIN_ID },
      data: { status: 'INSTALLED' },
    });
    await db.$executeRaw`DELETE FROM plugin_discord_notifications.deliveries`;
    await db.$executeRaw`DELETE FROM plugin_discord_notifications.connections`;
    await db.$executeRaw`DELETE FROM plugin_discord_notifications.seen`;
    send
      .mockReset()
      .mockResolvedValue({ status: 'DELIVERED', code: 'DELIVERED' });
  });
  afterAll(async () => {
    try {
      if (ownsSchema) {
        await db.plugin.deleteMany({ where: { id: PLUGIN_ID } });
        const [row] = await db.$queryRaw<
          { exists: boolean }[]
        >`SELECT to_regnamespace('plugin_discord_notifications') IS NOT NULL AS exists`;
        if (row.exists)
          await db.$transaction((tx) => discordDefinition.removeData(tx));
        await db.job.deleteMany({ where: { serviceId: service } });
        await db.notification.deleteMany({
          where: { userId: { in: [owner, other] } },
        });
        await db.adminAuditLog.deleteMany({
          where: { actorId: { in: [owner, other] } },
        });
        await db.service.deleteMany({ where: { id: service } });
        await db.serviceCategory.deleteMany({ where: { id: category } });
        await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
        await db.role.deleteMany({ where: { id: role } });
        if (!ownerHadPermission)
          await db.role.update({
            where: { id: ownerRole },
            data: { permissions: { disconnect: { name: 'discord:manage' } } },
          });
        if (!hadPermission)
          await db.permission.deleteMany({ where: { name: 'discord:manage' } });
        if (createdOwner) await db.role.delete({ where: { id: ownerRole } });
      }
    } finally {
      await db?.$disconnect();
      if (beforeUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = beforeUrl;
      if (beforeKey === undefined) delete process.env.PANEL_SECURITY_KEY;
      else process.env.PANEL_SECURITY_KEY = beforeKey;
    }
  });
  it('encrypts destinations, redacts responses, enforces ownership and rejects stale versions', async () => {
    const row = await create(),
      state = await api.state(owner, 'personal');
    expect(row.hasWebhook).toBe(true);
    expect(JSON.stringify(state)).not.toContain(webhook);
    const [stored] = await db.$queryRaw<
      { encrypted_url: string }[]
    >`SELECT encrypted_url FROM plugin_discord_notifications.connections WHERE id=${row.id}::uuid`;
    expect(stored.encrypted_url).not.toContain(webhook);
    expect((await api.state(other, 'personal')).connections).toHaveLength(0);
    await expect(
      api.save(other, { ...input(), version: row.version }, row.id),
    ).rejects.toThrow('DISCORD_ACCESS_DENIED');
    await api.save(
      owner,
      { ...input(), version: row.version, name: 'Updated' },
      row.id,
    );
    await expect(
      api.save(owner, { ...input(), version: row.version }, row.id),
    ).rejects.toThrow('DISCORD_VERSION_CONFLICT');
    expect(
      JSON.stringify(
        await db.adminAuditLog.findMany({ where: { actorId: owner } }),
      ),
    ).not.toContain(webhook);
  });
  it('checks service membership and administrative permissions independently', async () => {
    await expect(api.save(other, input())).rejects.toThrow();
    await expect(
      api.save(owner, {
        ...input(),
        scope: 'admin',
        events: ['system.alert'],
        serviceIds: [],
      }),
    ).rejects.toThrow('DISCORD_ACCESS_DENIED');
    await db.userRole.create({ data: { userId: owner, roleId: role } });
    await db.role.update({
      where: { id: role },
      data: { permissions: { connect: { name: 'discord:manage' } } },
    });
    const row = await api.save(owner, {
      ...input(),
      scope: 'admin',
      events: ['system.alert'],
      serviceIds: [],
    });
    expect((await api.state(owner, 'admin')).connections[0].id).toBe(row.id);
    await db.userRole.delete({
      where: { userId_roleId: { userId: owner, roleId: role } },
    });
    await expect(api.state(owner, 'admin')).rejects.toThrow(
      'DISCORD_ACCESS_DENIED',
    );
  });
  it('enforces a connection quota under concurrent creates', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 7 }, () => create()),
    );
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(5);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(2);
  });
  it('queues confirmed tests, waits for acknowledgement, and cancels pending items after configuration changes', async () => {
    const row = await create();
    await expect(api.test(owner, row.id, { confirm: false })).rejects.toThrow(
      'DISCORD_TEST_CONFIRMATION_REQUIRED',
    );
    await api.test(owner, row.id, { confirm: true });
    expect((await api.state(owner, 'personal')).history[0].status).toBe(
      'PENDING',
    );
    await new DiscordDispatcher(store, transport).deliverOne();
    expect(send).toHaveBeenCalledTimes(1);
    expect((await api.state(owner, 'personal')).history[0].status).toBe(
      'DELIVERED',
    );
    await api.test(owner, row.id, { confirm: true });
    await api.save(
      owner,
      { ...input(), version: row.version, name: 'New destination policy' },
      row.id,
    );
    expect(
      (await api.state(owner, 'personal')).history.some(
        (item) => item.status === 'CANCELLED',
      ),
    ).toBe(true);
  });
  it('retains uncertain outcomes without repeating a send after a worker interruption', async () => {
    const row = await create();
    await api.test(owner, row.id, { confirm: true });
    await db.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='SENDING',due_at=now()-interval '1 minute'`;
    await new DiscordDispatcher(store, transport).deliverOne();
    await new DiscordDispatcher(store, transport).deliverOne();
    expect(send).not.toHaveBeenCalled();
    expect((await api.state(owner, 'personal')).history[0]).toMatchObject({
      status: 'UNKNOWN',
      code: 'WORKER_INTERRUPTED',
    });
  });
  it('cancels a delivery when access is revoked after enqueue', async () => {
    const row = await create();
    await api.test(owner, row.id, { confirm: true });
    await db.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET event=${JSON.stringify({ key: 'revoke', kind: 'schedule.completed', serviceId: service, status: 'success', occurredAt: new Date().toISOString() })}::jsonb`;
    await db.service.update({
      where: { id: service },
      data: { userId: other },
    });
    try {
      await new DiscordDispatcher(store, transport).deliverOne();
      expect(send).not.toHaveBeenCalled();
      expect((await api.state(owner, 'personal')).history[0].status).toBe(
        'CANCELLED',
      );
    } finally {
      await db.service.update({
        where: { id: service },
        data: { userId: owner },
      });
    }
  });
  it('does not send a claimed delivery through a changed destination version', async () => {
    const row = await create();
    await api.test(owner, row.id, { confirm: true });
    await db.$executeRaw`UPDATE plugin_discord_notifications.connections SET version=version+1 WHERE id=${row.id}::uuid`;
    await new DiscordDispatcher(store, transport).deliverOne();
    expect(send).not.toHaveBeenCalled();
    expect((await api.state(owner, 'personal')).history[0]).toMatchObject({
      status: 'CANCELLED',
      code: 'CONFIGURATION_CHANGED',
    });
  });
  it('bounds HTTP 429 retries and keeps an ambiguous outcome terminal', async () => {
    const row = await create();
    await api.test(owner, row.id, { confirm: true });
    send.mockResolvedValue({
      status: 'PENDING',
      code: 'RATE_LIMITED',
      retrySeconds: 1,
    });
    const dispatcher = new DiscordDispatcher(store, transport);
    for (let i = 0; i < 5; i++) {
      await db.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET due_at=now()-interval '1 second'`;
      await dispatcher.deliverOne();
    }
    expect((await api.state(owner, 'personal')).history[0]).toMatchObject({
      status: 'FAILED',
      attempts: 5,
      code: 'RATE_LIMIT_EXHAUSTED',
    });
    await api.test(owner, row.id, { confirm: true });
    send.mockResolvedValue({
      status: 'UNKNOWN',
      code: 'NETWORK_OUTCOME_UNKNOWN',
    });
    await dispatcher.deliverOne();
    await dispatcher.deliverOne();
    expect(send).toHaveBeenCalledTimes(6);
  });
  it('serializes the administrative quota across different administrators', async () => {
    await db.userRole.createMany({
      data: [
        { userId: owner, roleId: role },
        { userId: other, roleId: role },
      ],
    });
    try {
      const results = await Promise.allSettled(
        Array.from({ length: 12 }, (_, i) =>
          api.save(i % 2 ? owner : other, {
            ...input(),
            scope: 'admin',
            events: ['system.alert'],
            serviceIds: [],
          }),
        ),
      );
      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(10);
    } finally {
      await db.userRole.deleteMany({ where: { roleId: role } });
    }
  });
  it('ingests safe job and schedule metadata once and excludes raw secrets', async () => {
    await create();
    const job = await db.job.create({
      data: {
        type: 'INSTALL',
        status: 'COMPLETED',
        userId: owner,
        serviceId: service,
        finishedAt: new Date(),
        errorMessage: 'NEVER_EXPORT_ME',
        installConfig: { secret: 'NEVER_EXPORT_ME' },
      },
    });
    await db.notification.create({
      data: {
        userId: owner,
        content:
          'tyravex:schedule:v1:' +
          JSON.stringify({
            serviceId: service,
            scheduleName: 'Nightly',
            status: 'COMPLETED',
            action: 'BACKUP',
            password: 'NEVER_EXPORT_ME',
          }),
      },
    });
    const feed = new DiscordFeed(store);
    await feed.ingest();
    await feed.ingest();
    const history = (await api.state(owner, 'personal')).history;
    expect(history).toHaveLength(2);
    expect(JSON.stringify(history)).not.toContain('NEVER_EXPORT_ME');
    expect(history.some((item) => item.event.scheduleName === 'Nightly')).toBe(
      true,
    );
    await db.job.delete({ where: { id: job.id } });
  });
  it('disables delivery without deleting configuration and requires deliberate re-enablement', async () => {
    const row = await create();
    await api.test(owner, row.id, { confirm: true });
    await lifecycle.disable(PLUGIN_ID, owner);
    expect(await store.enabled()).toBe(false);
    await new DiscordDispatcher(store, transport).deliverOne();
    expect(send).not.toHaveBeenCalled();
    await lifecycle.enable(PLUGIN_ID, owner);
    const state = await api.state(owner, 'personal');
    expect(state.connections[0].enabled).toBe(false);
    expect(state.history[0].status).toBe('CANCELLED');
  });
  it('keeps per-connection daily budgets and authorization isolated within a batch', async () => {
    const allowed = await create();
    const full = await api.save(owner, { ...input(), name: 'Budget fixture' });
    const event = {
      key: 'quota-' + randomUUID(),
      kind: 'schedule.completed' as const,
      status: 'success' as const,
      serviceId: service,
      occurredAt: new Date().toISOString(),
    };
    await db.$executeRaw`INSERT INTO plugin_discord_notifications.deliveries(id,connection_id,source_key,event,connection_version) SELECT gen_random_uuid(),${full.id}::uuid,'budget-'||i,${JSON.stringify(event)}::jsonb,${full.version} FROM generate_series(1,500) AS i`;
    // Same event settings with another account must never reuse the owner's authorization.
    await db.$executeRaw`INSERT INTO plugin_discord_notifications.connections(id,user_id,name,scope,enabled,language,service_ids,events,template,encrypted_url) SELECT gen_random_uuid(),${other},'Denied fixture',scope,enabled,language,service_ids,events,template,encrypted_url FROM plugin_discord_notifications.connections WHERE id=${allowed.id}::uuid`;
    event.occurredAt = new Date().toISOString();
    await store.transaction((tx) => enqueueDiscordEvent(tx, event));
    const deliveries = await db.$queryRaw<
      { connection_id: string }[]
    >`SELECT connection_id FROM plugin_discord_notifications.deliveries WHERE source_key=${event.key}`;
    expect(deliveries).toEqual([{ connection_id: allowed.id }]);
  });
  it('paginates fan-out beyond 500 recipients without dropping the remaining connections', async () => {
    const row = await create();
    // Bypass per-account creation quotas only to model a larger set of recipients in this owned fixture.
    await db.$executeRaw`INSERT INTO plugin_discord_notifications.connections(id,user_id,name,scope,enabled,language,service_ids,events,template,encrypted_url) SELECT gen_random_uuid(),user_id,'Fanout fixture',scope,enabled,language,service_ids,events,template,encrypted_url FROM plugin_discord_notifications.connections CROSS JOIN generate_series(1,505) WHERE id=${row.id}::uuid`;
    await db.notification.create({
      data: {
        userId: owner,
        content:
          'tyravex:schedule:v1:' +
          JSON.stringify({
            serviceId: service,
            scheduleName: 'Fanout',
            status: 'COMPLETED',
            action: 'BACKUP',
          }),
      },
    });
    const beforeQueries = db.getPerformanceSnapshot().queries.count;
    const feed = new DiscordFeed(store);
    await feed.ingest();
    await feed.ingest();
    const [count] = await db.$queryRaw<
      { count: bigint }[]
    >`SELECT count(*) FROM plugin_discord_notifications.deliveries`;
    expect(Number(count.count)).toBe(506);
    expect(
      db.getPerformanceSnapshot().queries.count - beforeQueries,
    ).toBeLessThan(200);
    expect((await api.state(owner, 'personal')).hasMore).toBe(true);
    // Two feed transactions each have a 15-second database timeout. This verifies
    // pagination and authorization, not a five-second load-performance target.
  }, 30000);
});
