import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  USER_LAST_SEEN_FILTERS,
  USER_LAST_SEEN_PERMISSION,
  type UserLastSeenFilter,
  type UserLastSeenSort,
} from '@/plugins/user-last-seen/contracts';

export interface RawLastSeenOptions {
  lastSeen?: unknown;
  lastSeenSort?: unknown;
}
export interface LastSeenOptions {
  filter: UserLastSeenFilter;
  sort?: UserLastSeenSort;
  requested: boolean;
}

export function mayReadLastSeen(permissions: readonly string[] = []): boolean {
  return (
    permissions.includes('user:read') &&
    permissions.includes(USER_LAST_SEEN_PERMISSION)
  );
}

export function lastSeenOptions(
  raw: RawLastSeenOptions = {},
  permissions: readonly string[] = [],
): LastSeenOptions {
  const requested =
    raw.lastSeen !== undefined || raw.lastSeenSort !== undefined;
  if (requested && !mayReadLastSeen(permissions))
    throw new ForbiddenException('USER_LAST_SEEN_PERMISSION_REQUIRED');
  if (
    raw.lastSeen !== undefined &&
    (typeof raw.lastSeen !== 'string' ||
      !USER_LAST_SEEN_FILTERS.includes(raw.lastSeen as UserLastSeenFilter))
  )
    throw new BadRequestException('USER_LAST_SEEN_INVALID_FILTER');
  if (
    raw.lastSeenSort !== undefined &&
    !['asc', 'desc'].includes(raw.lastSeenSort as string)
  )
    throw new BadRequestException('USER_LAST_SEEN_INVALID_SORT');
  return {
    filter: (raw.lastSeen as UserLastSeenFilter | undefined) ?? 'all',
    sort: raw.lastSeenSort as UserLastSeenSort | undefined,
    requested,
  };
}
