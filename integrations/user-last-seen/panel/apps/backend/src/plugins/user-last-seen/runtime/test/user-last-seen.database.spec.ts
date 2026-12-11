import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@/prisma/prisma.service';
import { requireIntegrationDatabase } from '@/test/test-database.guard';
import { FunctionalPluginInstallerService } from '@/modules/plugins/functional/functional-plugin-installer.service';
import { PluginLifecycleService } from '@/modules/plugins/lifecycle/plugin-lifecycle.service';
import { lockNativePlugin } from '@/modules/plugins/functional/native-plugin-registry';
import { userLastSeenDefinition } from '@/plugins/user-last-seen/definition';
import { AdminUsersService } from '@/modules/users/admin-users.service';
import { UserLastSeenService } from '../user-last-seen.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';

const url = requireIntegrationDatabase();
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

describe('User Last Seen recording, query scope and lifecycle on isolated PostgreSQL', () => {
  const pluginId = 'tyravex.user-last-seen';
  const permission = 'user-last-seen:read';
  const permissions = ['user:read', permission];
  const previousUrl = process.env.DATABASE_URL;
  const prefix = `uls_rows_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const day = 86_400_000;
  const at = new Date();
  let db: PrismaService;
  let recorder: UserLastSeenService;
  let usersService: AdminUsersService;
  let installer: FunctionalPluginInstallerService;
  let lifecycle: PluginLifecycleService;
  let actor: number;
  let ownsNamespace = false;
  let createdOwner = false;
  let hadPermission = false;
  let ownerHadPermission = false;
  let ownerId: string;
  const users: Array<{
    id: number;
    username: string;
    email: string;
    isActive: boolean;
  }> = [];

  const recordedAt = (index: number) =>
    new Date(at.getTime() - (index * 5 + 0.5) * day);
  const login = async (id: number) =>
    (
      await db.$queryRaw<Array<{ last_login_at: Date }>>`
    SELECT last_login_at FROM plugin_user_last_seen.logins WHERE user_id=${id}
  `
    )[0]?.last_login_at;
  const seed = async () => {
    // Keep connection-pool contention separate from the concurrency assertions below.
    for (let index = 0; index < 25; index += 5)
      await Promise.all(
        users
          .slice(index, index + 5)
          .map((user, offset) =>
            recorder.recordSuccessfulLogin(user.id, recordedAt(index + offset)),
          ),
      );
    expect(
      await db.$queryRaw`SELECT count(*)::integer AS total FROM plugin_user_last_seen.logins`,
    ).toEqual([{ total: 25 }]);
  };
  const cleanup = async () => {
    if (!ownsNamespace) return;
    await db.$transaction(async (tx) => {
      await lockNativePlugin(tx, pluginId);
      await tx.plugin.deleteMany({ where: { id: pluginId } });
      const [schema] = await tx.$queryRaw<Array<{ exists: boolean }>>`
        SELECT to_regnamespace('plugin_user_last_seen') IS NOT NULL AS exists
      `;
      if (schema.exists) await userLastSeenDefinition.removeData(tx);
    });
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    await db.$connect();
    const [namespace] = await db.$queryRaw<Array<{ exists: boolean }>>`
      SELECT to_regnamespace('plugin_user_last_seen') IS NOT NULL AS exists
    `;
    if (
      (await db.plugin.findUnique({ where: { id: pluginId } })) ||
      namespace.exists
    )
      throw new Error('User Last Seen fixture namespace already exists');
    ownsNamespace = true;
    const owner = await db.role.findUnique({
      where: { name: 'Owner' },
      include: { permissions: true },
    });
    ownerHadPermission = !!owner?.permissions.some(
      (row) => row.name === permission,
    );
    ownerId =
      owner?.id ?? (await db.role.create({ data: { name: 'Owner' } })).id;
    createdOwner = !owner;
    hadPermission = !!(await db.permission.findUnique({
      where: { name: permission },
    }));
    const actorName = `uls_actor_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    actor = (
      await db.user.create({
        data: {
          username: actorName,
          email: `${actorName}@uls.test.invalid`,
          password: 'test-fixture',
          isActive: true,
        },
      })
    ).id;
    for (let index = 0; index < 28; index++)
      users.push(
        await db.user.create({
          data: {
            username: `${prefix}_${index}`,
            email: `${prefix}_${index}@uls.test.invalid`,
            password: 'test-fixture',
            isActive: index % 4 !== 0,
          },
          select: { id: true, username: true, email: true, isActive: true },
        }),
      );
    recorder = new UserLastSeenService(db);
    usersService = new AdminUsersService(db, new PluginRuntimeService(db));
    installer = new FunctionalPluginInstallerService(db);
    lifecycle = new PluginLifecycleService(db);
    await recorder.recordSuccessfulLogin(users[0].id, at);
    expect(
      (
        await db.$queryRaw<
          Array<{ ready: boolean }>
        >`SELECT to_regnamespace('plugin_user_last_seen') IS NOT NULL AS ready`
      )[0].ready,
    ).toBe(false);
    await installer.install(pluginId, actor, pluginId);
  });
  beforeEach(async () => {
    await db.plugin.update({
      where: { id: pluginId },
      data: {
        type: 'INTEGRATION',
        status: 'INSTALLED',
        storagePath: `native/${pluginId}`,
        version: '0.1.0',
      },
    });
    await db.$executeRaw`DELETE FROM plugin_user_last_seen.logins WHERE user_id IN (${Prisma.join(users.map((user) => user.id))})`;
  });
  afterAll(async () => {
    try {
      if (ownsNamespace) {
        await cleanup();
        if (actor)
          await db.adminAuditLog.deleteMany({ where: { actorId: actor } });
        await db.user.deleteMany({
          where: {
            id: {
              in: [...users.map((user) => user.id), ...(actor ? [actor] : [])],
            },
          },
        });
        if (ownerId && !ownerHadPermission)
          await db.role.update({
            where: { id: ownerId },
            data: { permissions: { disconnect: [{ name: permission }] } },
          });
        if (!hadPermission)
          await db.permission.deleteMany({ where: { name: permission } });
        if (createdOwner) await db.role.delete({ where: { id: ownerId } });
      }
    } finally {
      await db?.$disconnect();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
    }
  });

  it('records monotonically for the same user and permits different users under a shared lifecycle lock', async () => {
    const user = users[0];
    await recorder.recordSuccessfulLogin(user.id, recordedAt(1));
    await Promise.all(
      [at, recordedAt(0), recordedAt(2)].map((time) =>
        recorder.recordSuccessfulLogin(user.id, time),
      ),
    );
    expect((await login(user.id))?.toISOString()).toBe(at.toISOString());

    const acquired = deferred();
    const release = deferred();
    const holder = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext('tyravex.user-last-seen.lifecycle'))::text`;
        acquired.resolve();
        await release.promise;
      },
      { timeout: 5000 },
    );
    try {
      await acquired.promise;
      await Promise.all(
        users
          .slice(1, 4)
          .map((other) => recorder.recordSuccessfulLogin(other.id, at)),
      );
      for (const other of users.slice(1, 4))
        expect((await login(other.id))?.toISOString()).toBe(at.toISOString());
    } finally {
      release.resolve();
      await holder;
    }
  });
  it('sorts the complete result before pagination with stable ties and unknown dates last in either direction', async () => {
    await seed();
    const search = `${prefix}_`;
    const ascending = await usersService.list(
      '1',
      search,
      undefined,
      { lastSeenSort: 'asc' },
      permissions,
    );
    const expectedKnown = users
      .slice(0, 25)
      .reverse()
      .map((user) => user.id);
    expect(ascending).toHaveProperty('userLastSeenEnabled', true);
    expect(ascending.items.map((row) => row.id)).toEqual(
      expectedKnown.slice(0, 20),
    );
    const second = await usersService.list(
      '2',
      search,
      undefined,
      { lastSeenSort: 'asc' },
      permissions,
    );
    expect(second.items.slice(0, 5).map((row) => row.id)).toEqual(
      expectedKnown.slice(20),
    );
    expect(
      second.items
        .slice(5)
        .every((row) => 'lastLoginAt' in row && row.lastLoginAt === null),
    ).toBe(true);
    const descending = await usersService.list(
      '1',
      search,
      undefined,
      { lastSeenSort: 'desc' },
      permissions,
    );
    expect(descending.items.map((row) => row.id)).toEqual(
      users.slice(0, 20).map((user) => user.id),
    );
    await recorder.recordSuccessfulLogin(users[1].id, recordedAt(0));
    const tied = await usersService.list(
      '1',
      search,
      undefined,
      { lastSeenSort: 'desc' },
      permissions,
    );
    expect(tied.items.slice(0, 2).map((row) => row.id)).toEqual([
      users[0].id,
      users[1].id,
    ]);
    const ordinary = await usersService.list(
      '1',
      search,
      undefined,
      {},
      permissions,
    );
    expect(ordinary.items.map((row) => row.id)).toEqual(
      users.slice(0, 20).map((user) => user.id),
    );
  });
  it('combines global inactivity or unknown filters with account status and case-insensitive search', async () => {
    await seed();
    for (const days of [7, 30, 90] as const) {
      const result = await usersService.list(
        '1',
        prefix.toUpperCase(),
        'active',
        { lastSeen: `inactive${days}`, lastSeenSort: 'desc' },
        permissions,
      );
      const expected = users
        .slice(0, 25)
        .filter(
          (user, index) =>
            user.isActive &&
            recordedAt(index).getTime() < at.getTime() - days * day,
        );
      expect(result.total).toBe(expected.length);
      expect(result.items.map((row) => row.id)).toEqual(
        expected.slice(0, 20).map((row) => row.id),
      );
      expect(
        result.items.every(
          (row) => 'lastLoginAt' in row && row.lastLoginAt !== null,
        ),
      ).toBe(true);
    }
    const unknown = await usersService.list(
      '1',
      prefix,
      'disabled',
      { lastSeen: 'unknown' },
      permissions,
    );
    expect(unknown.items.map((row) => row.id)).toEqual(
      users
        .slice(25)
        .filter((user) => !user.isActive)
        .map((user) => user.id),
    );
    const email = await usersService.list(
      '1',
      users[24].email,
      'disabled',
      { lastSeen: 'inactive90' },
      permissions,
    );
    expect(email.total).toBe(1);
    expect(email.items[0].id).toBe(users[24].id);
  });
  it('waits for disablement and rechecks status before a queued recorder or protected read can access history', async () => {
    const acquired = deferred();
    const release = deferred();
    const holder = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('tyravex.user-last-seen.lifecycle'))::text`;
        acquired.resolve();
        await release.promise;
        await tx.plugin.update({
          where: { id: pluginId },
          data: { status: 'DISABLED' },
        });
      },
      { timeout: 5000 },
    );
    await acquired.promise;
    const write = recorder.recordSuccessfulLogin(users[0].id, at);
    const read = usersService
      .list('1', prefix, undefined, { lastSeen: 'all' }, permissions)
      .then(
        (value) => ({ value, error: undefined }),
        (error: unknown) => ({ error, value: undefined }),
      );
    try {
      expect(
        await Promise.race([
          write.then(() => true),
          new Promise<boolean>((resolve) =>
            setTimeout(() => resolve(false), 25),
          ),
        ]),
      ).toBe(false);
    } finally {
      release.resolve();
      await holder;
    }
    await write;
    expect(await login(users[0].id)).toBeUndefined();
    expect((await read).error).toMatchObject({
      message: 'PLUGIN_USER_QUERY_UNAVAILABLE',
    });
    const fallback = await usersService.list(
      '1',
      prefix,
      undefined,
      {},
      permissions,
    );
    expect(fallback).not.toHaveProperty('userLastSeenEnabled');
    expect(await usersService.get(users[0].id, permissions)).not.toHaveProperty(
      'lastLoginAt',
    );
    await lifecycle.enable(pluginId, actor);
    expect(await usersService.get(users[0].id, permissions)).toHaveProperty(
      'lastLoginAt',
      null,
    );
  });
  it('never exposes history or writes when the native plugin registration is incompatible', async () => {
    await recorder.recordSuccessfulLogin(users[0].id, recordedAt(1));
    for (const wrong of [
      { type: 'LANGUAGE' as const },
      { version: '99.0.0' },
      { storagePath: 'another-plugin' },
    ]) {
      await db.plugin.update({
        where: { id: pluginId },
        data: {
          type: 'INTEGRATION',
          version: '0.1.0',
          storagePath: `native/${pluginId}`,
          ...wrong,
        },
      });
      await recorder.recordSuccessfulLogin(users[0].id, at);
      expect((await login(users[0].id))?.toISOString()).toBe(
        recordedAt(1).toISOString(),
      );
      expect(
        await usersService.get(users[0].id, permissions),
      ).not.toHaveProperty('lastLoginAt');
      await expect(
        usersService.list(
          '1',
          prefix,
          undefined,
          { lastSeen: 'all' },
          permissions,
        ),
      ).rejects.toThrow('PLUGIN_USER_QUERY_UNAVAILABLE');
    }
  });
  it('omits metadata without the dedicated grant and deletes history when its account is deleted', async () => {
    await recorder.recordSuccessfulLogin(users[27].id, at);
    const list = await usersService.list('1', prefix, undefined, {}, [
      'user:read',
    ]);
    expect(list).not.toHaveProperty('userLastSeenEnabled');
    expect(list.items.every((row) => !('lastLoginAt' in row))).toBe(true);
    expect(
      await usersService.get(users[27].id, ['user:read']),
    ).not.toHaveProperty('lastLoginAt');
    await expect(
      usersService.list('1', prefix, undefined, { lastSeen: 'unknown' }, [
        'user:read',
      ]),
    ).rejects.toThrow('USER_LAST_SEEN_PERMISSION_REQUIRED');
    await db.user.delete({ where: { id: users[27].id } });
    expect(await login(users[27].id)).toBeUndefined();
  });
});
