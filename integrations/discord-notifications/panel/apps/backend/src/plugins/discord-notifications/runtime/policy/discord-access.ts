import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { filterEnabledNativePermissions } from '@/rbac/plugin-roles/native-plugin-permissions';
import { resolveServiceAccess } from '@/modules/services/access/service-access.service';
import type { DiscordEvent } from '../../contracts/types';
import type { StoredConnection } from '../storage/discord-store';
import { assertDiscordNotificationPreferences } from '../events/discord-preferences';
export async function accountPermissions(
  tx: Prisma.TransactionClient,
  userId: number,
) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      roles: {
        select: {
          role: { select: { permissions: { select: { name: true } } } },
        },
      },
    },
  });
  if (!user?.isActive) throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  return new Set(
    await filterEnabledNativePermissions(
      tx,
      user.roles.flatMap((binding) =>
        binding.role.permissions.map((p) => p.name),
      ),
    ),
  );
}
export const managesAdmin = (permissions: ReadonlySet<string>) =>
  permissions.has('discord:manage') && permissions.has('system:read');
export async function connectionAccess(
  tx: Prisma.TransactionClient,
  actor: number,
  row: StoredConnection,
) {
  const permissions = await accountPermissions(tx, actor);
  if (
    row.scope === 'admin' ? !managesAdmin(permissions) : row.user_id !== actor
  )
    throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  return permissions;
}
export async function eventAccess(
  tx: Prisma.TransactionClient,
  row: StoredConnection,
  event: DiscordEvent,
) {
  const permissions = await accountPermissions(tx, row.user_id);
  if (row.scope === 'admin' && !managesAdmin(permissions))
    throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  if (event.kind === 'test') return;
  if (!row.events.includes(event.kind))
    throw new ForbiddenException('DISCORD_EVENT_DISABLED');
  await assertDiscordNotificationPreferences(
    tx,
    row.user_id,
    event,
    [...permissions],
    row.enabled,
  );
  if (event.kind === 'system.alert') {
    if (row.scope !== 'admin' || !managesAdmin(permissions))
      throw new ForbiddenException('DISCORD_ACCESS_DENIED');
    return;
  }
  if (!event.serviceId || !row.service_ids.includes(event.serviceId))
    throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  const required = event.kind.startsWith('schedule.')
    ? 'service:schedules:view'
    : event.kind.startsWith('backup.')
      ? 'service:backups:view'
      : event.kind === 'service.failed'
        ? 'service:operations:view'
        : 'service:view';
  await resolveServiceAccess(
    tx,
    row.user_id,
    event.serviceId,
    ['service:view', required],
    row.scope === 'admin' && permissions.has('service:read:any'),
  );
}
