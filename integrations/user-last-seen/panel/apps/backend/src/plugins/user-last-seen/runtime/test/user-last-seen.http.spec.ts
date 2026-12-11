import type { ExecutionContext, INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '@/prisma/prisma.service';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { AdminUsersController } from '@/modules/users/admin-users.controller';
import { AdminUsersService } from '@/modules/users/admin-users.service';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';

describe('User Last Seen HTTP authorization and optional metadata', () => {
  let app: INestApplication;
  let permissions: string[];
  let installed: boolean;
  let schemaReady: boolean;
  const at = new Date('2026-12-04T10:00:00Z');
  const users = [
    {
      id: 8,
      username: 'unknown',
      email: 'unknown@example.invalid',
      isActive: true,
    },
    {
      id: 9,
      username: 'known',
      email: 'known@example.invalid',
      isActive: true,
    },
  ];
  const tx = {
    plugin: { findFirst: jest.fn() },
    user: { count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  const prisma = { ...tx, $transaction: jest.fn() };
  const get = (path = '/admin/users') =>
    request(app.getHttpServer() as Server).get(path);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        AdminUsersService,
        PluginRuntimeService,
        PermissionsGuard,
        { provide: PrismaService, useValue: prisma },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          context.switchToHttp().getRequest<{ user: unknown }>().user = {
            id: 7,
            permissions,
          };
          return true;
        },
      })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(() => app?.close());
  beforeEach(() => {
    jest.resetAllMocks();
    permissions = ['user:read', 'user-last-seen:read'];
    installed = true;
    schemaReady = true;
    prisma.$transaction.mockImplementation(
      (work: ((db: typeof tx) => Promise<unknown>) | Promise<unknown>[]) =>
        typeof work === 'function' ? work(tx) : Promise.all(work),
    );
    tx.plugin.findFirst.mockImplementation(() =>
      Promise.resolve(installed ? { id: 'tyravex.user-last-seen' } : null),
    );
    tx.user.count.mockResolvedValue(2);
    tx.user.findMany.mockResolvedValue(users);
    tx.user.findUnique.mockImplementation(
      ({ where }: { where: { id: number } }) =>
        Promise.resolve(users.find((user) => user.id === where.id) ?? null),
    );
    tx.$queryRaw.mockImplementation(
      (parts: TemplateStringsArray, ...values: unknown[]) => {
        const sql = parts.join('');
        if (sql.includes('to_regclass'))
          return Promise.resolve([{ ready: schemaReady }]);
        if (sql.includes('count(*)')) return Promise.resolve([{ total: 2n }]);
        if (sql.includes('AS user_id'))
          return Promise.resolve([
            { user_id: 9, last_login_at: at },
            { user_id: 8, last_login_at: null },
          ]);
        if (sql.includes('WHERE user_id='))
          return Promise.resolve(
            values[0] === 9 ? [{ user_id: 9, last_login_at: at }] : [],
          );
        return Promise.resolve([]);
      },
    );
  });

  it('keeps the existing list and details unchanged without the dedicated permission', async () => {
    permissions = ['user:read'];
    const list = await get().expect(200);
    expect(list.body).not.toHaveProperty('userLastSeenEnabled');
    expect(list.body).toHaveProperty('items', users);
    const detail = await get('/admin/users/9').expect(200);
    expect(detail.body).toEqual(users[1]);
    expect(tx.plugin.findFirst).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
  it.each(['lastSeen=all', 'lastSeen=unknown', 'lastSeenSort=desc'])(
    'rejects explicit metadata queries without their permission: %s',
    async (query) => {
      permissions = ['user:read'];
      const response = await get(`/admin/users?${query}`).expect(403);
      expect(response.body).toHaveProperty(
        'message',
        'USER_LAST_SEEN_PERMISSION_REQUIRED',
      );
      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.user.findMany).not.toHaveBeenCalled();
    },
  );
  it('does not let the plugin permission bypass the existing user:read guard', async () => {
    permissions = ['user-last-seen:read'];
    await get().expect(403);
    await get('/admin/users/9').expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.user.findUnique).not.toHaveBeenCalled();
  });
  it('returns dates or explicit unknown values only when the feature and both grants are active', async () => {
    const response = await get('/admin/users?lastSeenSort=desc').expect(200);
    expect(response.body).toMatchObject({
      userLastSeenEnabled: true,
      total: 2,
      page: 1,
      limit: 20,
      items: [
        { id: 9, lastLoginAt: at.toISOString() },
        { id: 8, lastLoginAt: null },
      ],
    });
    expect(tx.user.findMany).toHaveBeenCalledTimes(1);
    const [query] = tx.user.findMany.mock.calls[0] as unknown as [unknown];
    expect(query).toMatchObject({
      where: { id: { in: [9, 8] } },
      select: { id: true, username: true, email: true },
    });
    const known = await get('/admin/users/9').expect(200);
    expect(known.body).toHaveProperty('lastLoginAt', at.toISOString());
    const unknown = await get('/admin/users/8').expect(200);
    expect(unknown.body).toHaveProperty('lastLoginAt', null);
  });
  it.each(['inactive', 'schema missing'])(
    'rechecks availability for every request: %s',
    async (state) => {
      await get().expect(200);
      if (state === 'inactive') installed = false;
      else schemaReady = false;
      const list = await get().expect(200);
      expect(list.body).not.toHaveProperty('userLastSeenEnabled');
      expect(list.body).toHaveProperty('items', users);
      const detail = await get('/admin/users/9').expect(200);
      expect(detail.body).not.toHaveProperty('lastLoginAt');
      const denied = await get('/admin/users?lastSeen=all').expect(403);
      expect(denied.body).toHaveProperty(
        'message',
        'PLUGIN_USER_QUERY_UNAVAILABLE',
      );
    },
  );
  it.each([
    'lastSeen=never',
    'lastSeenSort=DESC',
    'lastSeen=all&lastSeen=unknown',
    'lastSeenSort=desc%3BDROP%20TABLE',
  ])('validates metadata query parameters: %s', async (query) => {
    await get(`/admin/users?${query}`).expect(400);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });
});
