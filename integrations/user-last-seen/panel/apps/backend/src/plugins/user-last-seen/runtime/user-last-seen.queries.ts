import { Prisma } from '@prisma/client';
import type { LastSeenOptions } from './user-last-seen.policy';

export interface LastSeenPageInput extends LastSeenOptions {
  page: number;
  limit: number;
  search: string;
  status?: string;
}
export interface LoginRow {
  user_id: number;
  last_login_at: Date | null;
}

export function lastSeenWhere(input: LastSeenPageInput): Prisma.Sql {
  const conditions: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (input.search) {
    const search = `%${input.search}%`;
    conditions.push(
      Prisma.sql`(u."username" ILIKE ${search} OR u."email" ILIKE ${search})`,
    );
  }
  if (input.status === 'active')
    conditions.push(Prisma.sql`u."isActive" = true`);
  else if (input.status === 'disabled')
    conditions.push(Prisma.sql`u."isActive" = false`);
  if (input.filter === 'unknown')
    conditions.push(Prisma.sql`l.user_id IS NULL`);
  else if (input.filter !== 'all') {
    const days = { inactive7: 7, inactive30: 30, inactive90: 90 }[input.filter];
    conditions.push(
      Prisma.sql`l.last_login_at IS NOT NULL AND l.last_login_at < CURRENT_TIMESTAMP - (${days}::integer * INTERVAL '1 day')`,
    );
  }
  return Prisma.join(conditions, ' AND ');
}

export function lastSeenOrder(sort?: LastSeenOptions['sort']): Prisma.Sql {
  if (sort === 'asc')
    return Prisma.sql`l.last_login_at ASC NULLS LAST, u."id" ASC`;
  if (sort === 'desc')
    return Prisma.sql`l.last_login_at DESC NULLS LAST, u."id" ASC`;
  return Prisma.sql`u."id" ASC`;
}
