import type { Prisma } from '@prisma/client';
import type { PrismaService } from '@/prisma/prisma.service';
import { discordChannelAvailability } from '../events/channel-availability';

describe('optional Discord channel readiness', () => {
  const original = process.env.PANEL_SECURITY_KEY;
  afterEach(() => {
    if (original === undefined) delete process.env.PANEL_SECURITY_KEY;
    else process.env.PANEL_SECURITY_KEY = original;
  });
  it.each([undefined, '', 'not-a-key'])(
    'returns no available recipients without a usable encryption key (%s)',
    async (key) => {
      if (key === undefined) delete process.env.PANEL_SECURITY_KEY;
      else process.env.PANEL_SECURITY_KEY = key;
      const query = jest.fn();
      expect(
        await discordChannelAvailability(
          { $queryRaw: query } as unknown as PrismaService,
          [7],
          'ADMIN',
        ),
      ).toEqual([]);
      expect(query).not.toHaveBeenCalled();
    },
  );
  it('rechecks readiness when the key is configured and preserves audience filtering', async () => {
    delete process.env.PANEL_SECURITY_KEY;
    const query = jest
      .fn<Promise<{ user_id: number }[]>, [Prisma.Sql]>()
      .mockResolvedValue([{ user_id: 7 }]);
    const prisma = { $queryRaw: query } as unknown as PrismaService;
    expect(await discordChannelAvailability(prisma, [7], 'PERSONAL')).toEqual(
      [],
    );
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 1).toString('base64');
    expect(await discordChannelAvailability(prisma, [7], 'ADMIN')).toEqual([7]);
    const sql = query.mock.calls[0][0];
    expect(sql.values).toContain('admin');
    expect(sql.values).toContain(7);
    expect(sql.sql).toContain('discord:manage');
    expect(sql.sql).toContain('system:read');
  });
  it('does not hide database failures or query empty recipient lists', async () => {
    process.env.PANEL_SECURITY_KEY = Buffer.alloc(32, 1).toString('base64');
    const failure = new Error('storage unavailable');
    const query = jest.fn().mockRejectedValue(failure);
    const prisma = { $queryRaw: query } as unknown as PrismaService;
    expect(await discordChannelAvailability(prisma, [], 'PERSONAL')).toEqual(
      [],
    );
    expect(query).not.toHaveBeenCalled();
    await expect(
      discordChannelAvailability(prisma, [7], 'PERSONAL'),
    ).rejects.toBe(failure);
  });
});
