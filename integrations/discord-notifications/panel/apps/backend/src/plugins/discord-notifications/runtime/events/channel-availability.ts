import { ServiceUnavailableException } from '@nestjs/common';
import type { PrismaService } from '@/prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { securityKey } from '@/infrastructure/security/secret-vault';
/** Provider-owned storage stays behind the host hook; no webhook URL leaves the plugin. */
export async function discordChannelAvailability(
  prisma: PrismaService,
  userIds: readonly number[],
  audience: 'PERSONAL' | 'ADMIN',
) {
  // An installed but unconfigured optional channel is unavailable, not a failed delivery.
  // Keep the encryption requirement for every write/send and recheck readiness on each probe.
  try {
    securityKey();
  } catch (error) {
    if (
      error instanceof ServiceUnavailableException &&
      error.message === 'SECURITY_KEY_REQUIRED'
    )
      return [];
    throw error;
  }
  const ids = [...new Set(userIds)].slice(0, 200);
  if (!ids.length) return [];
  const rows = await prisma.$queryRaw<{ user_id: number }[]>(Prisma.sql`
 SELECT DISTINCT c.user_id FROM plugin_discord_notifications.connections c JOIN "User" u ON u.id=c.user_id
 WHERE c.enabled=TRUE AND c.encrypted_url<>'' AND c.scope=${audience === 'ADMIN' ? 'admin' : 'personal'}
 AND c.user_id IN (${Prisma.join(ids)}) AND u."isActive"=TRUE
 AND (${audience !== 'ADMIN'} OR (EXISTS(SELECT 1 FROM "UserRole" ur JOIN "_PermissionToRole" pr ON pr."B"=ur."roleId" JOIN "Permission" p ON p.id=pr."A" WHERE ur."userId"=c.user_id AND p.name='discord:manage') AND EXISTS(SELECT 1 FROM "UserRole" ur JOIN "_PermissionToRole" pr ON pr."B"=ur."roleId" JOIN "Permission" p ON p.id=pr."A" WHERE ur."userId"=c.user_id AND p.name='system:read')))
 `);
  return rows.map((row) => row.user_id);
}
