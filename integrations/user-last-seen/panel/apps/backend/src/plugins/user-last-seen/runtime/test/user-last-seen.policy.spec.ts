import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { lastSeenOptions, mayReadLastSeen } from '../user-last-seen.policy';
import { lastSeenOrder, lastSeenWhere } from '../user-last-seen.queries';

const permissions = ['user:read', 'user-last-seen:read'];
describe('User Last Seen permissions and query validation', () => {
  it('does not imply the plugin grant from user:read or a role label', () => {
    expect(mayReadLastSeen(['user:read'])).toBe(false);
    expect(mayReadLastSeen(['user-last-seen:read'])).toBe(false);
    expect(mayReadLastSeen(['Owner'])).toBe(false);
    expect(mayReadLastSeen(permissions)).toBe(true);
    expect(lastSeenOptions()).toEqual({ filter: 'all', requested: false });
  });
  it.each([
    { lastSeen: 'all' },
    { lastSeen: 'unknown' },
    { lastSeenSort: 'desc' },
    { lastSeen: "' OR 1=1" },
  ])(
    'rejects explicit metadata queries without both permissions: %j',
    (input) => {
      expect(() => lastSeenOptions(input, ['user:read'])).toThrow(
        ForbiddenException,
      );
    },
  );
  it.each(['all', 'unknown', 'inactive7', 'inactive30', 'inactive90'])(
    'accepts only the declared filter %s',
    (lastSeen) => {
      expect(
        lastSeenOptions({ lastSeen, lastSeenSort: 'asc' }, permissions),
      ).toEqual({ filter: lastSeen, sort: 'asc', requested: true });
    },
  );
  it.each([
    { lastSeen: '' },
    { lastSeen: 'never' },
    { lastSeen: ['unknown'] },
    { lastSeenSort: ['asc'] },
    { lastSeenSort: 'ASC' },
    { lastSeenSort: 'desc;DROP TABLE users' },
  ])('rejects malformed or forged sort/filter values: %j', (input) => {
    expect(() => lastSeenOptions(input, permissions)).toThrow(
      BadRequestException,
    );
  });
  it('keeps global ordering deterministic and never maps unknown dates to inactivity', () => {
    expect(lastSeenOrder().text).toBe('u."id" ASC');
    for (const sort of ['asc', 'desc'] as const)
      expect(lastSeenOrder(sort).text).toContain('NULLS LAST, u."id" ASC');
    const input = {
      page: 1,
      limit: 20,
      requested: true,
      search: "a%' OR 1=1 --",
      status: 'disabled',
      filter: 'inactive30' as const,
    };
    const where = lastSeenWhere(input);
    expect(where.text).toContain('l.last_login_at IS NOT NULL');
    expect(where.text).toContain('u."isActive" = false');
    expect(where.text).not.toContain(input.search);
    expect(where.values).toContain(`%${input.search}%`);
    expect(where.values).toContain(30);
    expect(lastSeenWhere({ ...input, filter: 'unknown' }).text).toContain(
      'l.user_id IS NULL',
    );
  });
});
