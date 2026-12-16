import { Logger } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import { UserLastSeenService } from '../user-last-seen.service';

describe('Optional User Last Seen recorder and reads', () => {
  const permissions = ['user:read', 'user-last-seen:read'];
  const at = new Date('2026-12-04T10:00:00Z');
  const tx = {
    plugin: { findFirst: jest.fn() },
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  };
  const prisma = { $transaction: jest.fn() };
  let service: UserLastSeenService;
  const statements = (fn: typeof tx.$queryRaw) =>
    fn.mock.calls.map(([parts]) => (parts as TemplateStringsArray).join(''));
  beforeEach(() => {
    jest.resetAllMocks();
    service = new UserLastSeenService(prisma as unknown as PrismaService);
    prisma.$transaction.mockImplementation(
      (work: (db: typeof tx) => Promise<unknown>) => work(tx),
    );
    tx.plugin.findFirst.mockResolvedValue({ id: 'tyravex.user-last-seen' });
    tx.$queryRaw.mockImplementation((parts: TemplateStringsArray) => {
      const sql = parts.join('');
      if (sql.includes('to_regclass'))
        return Promise.resolve([{ ready: true }]);
      if (sql.includes('count(*)')) return Promise.resolve([{ total: 3n }]);
      if (sql.includes('AS user_id'))
        return Promise.resolve([
          { user_id: 3, last_login_at: at },
          { user_id: 1, last_login_at: null },
        ]);
      if (sql.includes('WHERE user_id='))
        return Promise.resolve([{ user_id: 3, last_login_at: at }]);
      return Promise.resolve([]);
    });
  });
  it('writes only after the shared lifecycle lock and current native installation checks', async () => {
    await service.recordSuccessfulLogin(7, at);
    expect(statements(tx.$queryRaw)[0]).toContain(
      'pg_advisory_xact_lock_shared',
    );
    expect(tx.plugin.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'tyravex.user-last-seen',
        type: 'INTEGRATION',
        status: 'INSTALLED',
        storagePath: 'native/tyravex.user-last-seen',
        version: { in: ['0.2.1', '0.2.0', '0.1.1', '0.1.0'] },
      },
      select: { id: true },
    });
    expect(statements(tx.$executeRaw).join('\n')).toContain(
      'GREATEST(plugin_user_last_seen.logins.last_login_at,EXCLUDED.last_login_at)',
    );
    const [, id, savedAt] = tx.$executeRaw.mock.calls[2] as [
      TemplateStringsArray,
      number,
      Date,
    ];
    expect(id).toBe(7);
    expect(savedAt).toBe(at);
    const [, options] = prisma.$transaction.mock.calls[0] as [unknown, unknown];
    expect(options).toEqual({ maxWait: 500, timeout: 1500 });
  });
  it('does not access tracking tables when the plugin is missing or disabled', async () => {
    tx.plugin.findFirst.mockResolvedValue(null);
    await expect(service.recordSuccessfulLogin(7)).resolves.toBeUndefined();
    expect(statements(tx.$queryRaw)).toHaveLength(1);
    expect(
      statements(tx.$executeRaw).some((sql) => sql.includes('INSERT INTO')),
    ).toBe(false);
    expect(await service.detail(7, permissions)).toBeNull();
  });
  it('does not create schema or records if an installed plugin schema is missing', async () => {
    tx.$queryRaw.mockResolvedValue([{ ready: false }]);
    await service.recordSuccessfulLogin(7);
    expect(
      statements(tx.$executeRaw).some((sql) => /INSERT|CREATE|ALTER/.test(sql)),
    ).toBe(false);
  });
  it('never blocks login on plugin failure and warns without identifiers or database errors', async () => {
    const warning = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => {});
    prisma.$transaction.mockRejectedValue(
      new Error(
        'private-user@example.com password=secret timestamp=2026-12-04',
      ),
    );
    await expect(service.recordSuccessfulLogin(7)).resolves.toBeUndefined();
    await expect(service.recordSuccessfulLogin(7)).resolves.toBeUndefined();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warning.mock.calls)).not.toMatch(
      /private-user|password|2026|7/,
    );
    warning.mockRestore();
  });
  it.each([
    [0, at],
    [-1, at],
    [1.5, at],
    [7, new Date(NaN)],
  ] as const)('ignores malformed internal arguments %s', async (id, when) => {
    await service.recordSuccessfulLogin(id, when);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('does not query any plugin data without both permissions', async () => {
    expect(await service.detail(7, ['user:read'])).toBeNull();
    const load = jest.fn();
    expect(
      await service.page(
        { page: 1, limit: 20, search: '', filter: 'all', requested: false },
        ['user:read'],
        load,
      ),
    ).toBeNull();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
  });
  it('loads one batch, follows the globally selected order and represents missing dates as null', async () => {
    const load = jest.fn().mockResolvedValue([
      { id: 1, username: 'Unknown' },
      { id: 3, username: 'Known' },
    ]);
    const result = await service.page(
      {
        page: 2,
        limit: 20,
        search: 'name',
        status: 'active',
        filter: 'all',
        sort: 'desc',
        requested: true,
      },
      permissions,
      load,
    );
    expect(result).toEqual({
      total: 3,
      items: [
        { id: 3, username: 'Known', lastLoginAt: at.toISOString() },
        { id: 1, username: 'Unknown', lastLoginAt: null },
      ],
    });
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith(tx, [3, 1]);
  });
  it('does not call the batch loader when a page has no matching user IDs', async () => {
    tx.$queryRaw.mockImplementation((parts: TemplateStringsArray) =>
      Promise.resolve(
        parts.join('').includes('to_regclass')
          ? [{ ready: true }]
          : parts.join('').includes('count(*)')
            ? [{ total: 0n }]
            : [],
      ),
    );
    const load = jest.fn();
    expect(
      await service.page(
        { page: 1, limit: 20, search: '', filter: 'unknown', requested: true },
        permissions,
        load,
      ),
    ).toEqual({ total: 0, items: [] });
    expect(load).not.toHaveBeenCalled();
  });
});
