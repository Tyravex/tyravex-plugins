import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { USER_LAST_SEEN_PLUGIN_ID } from '@/plugins/user-last-seen/contracts';
import { userLastSeenManifest } from '@/plugins/user-last-seen/manifest';
import { acceptedNativePluginVersions } from '@/modules/plugins/functional/native-plugin-version';
import { PrismaService } from '@/prisma/prisma.service';
import { mayReadLastSeen } from './user-last-seen.policy';
import {
  lastSeenOrder,
  lastSeenWhere,
  type LastSeenPageInput,
  type LoginRow,
} from './user-last-seen.queries';

type Tx = Prisma.TransactionClient;
export interface LastSeenPage<T> {
  items: Array<T & { lastLoginAt: string | null }>;
  total: number;
}

@Injectable()
export class UserLastSeenService {
  private readonly logger = new Logger(UserLastSeenService.name);
  private lastWarning?: number;
  constructor(private readonly prisma: PrismaService) {}

  private warn() {
    if (
      this.lastWarning !== undefined &&
      Date.now() - this.lastWarning < 60_000
    )
      return;
    this.lastWarning = Date.now();
    // Never log user identifiers, login timestamps, query arguments or database errors.
    this.logger.warn(
      'User Last Seen is unavailable; optional tracking or metadata was skipped.',
    );
  }
  private async active(tx: Tx): Promise<boolean> {
    const plugin = await tx.plugin.findFirst({
      where: {
        id: USER_LAST_SEEN_PLUGIN_ID,
        type: 'INTEGRATION',
        status: 'INSTALLED',
        storagePath: `native/${USER_LAST_SEEN_PLUGIN_ID}`,
        version: { in: acceptedNativePluginVersions(userLastSeenManifest) },
      },
      select: { id: true },
    });
    if (!plugin) return false;
    const [schema] = await tx.$queryRaw<
      Array<{ ready: boolean }>
    >`SELECT to_regclass('plugin_user_last_seen.logins') IS NOT NULL AS ready`;
    return schema?.ready === true;
  }
  async recordSuccessfulLogin(
    userId: number,
    at: Date = new Date(),
  ): Promise<void> {
    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !(at instanceof Date) ||
      !Number.isFinite(at.getTime())
    )
      return;
    try {
      await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '400ms'`;
          await tx.$executeRaw`SET LOCAL statement_timeout = '800ms'`;
          await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext('tyravex.user-last-seen.lifecycle'))::text`;
          if (!(await this.active(tx))) return;
          await tx.$executeRaw`INSERT INTO plugin_user_last_seen.logins (user_id,last_login_at) VALUES (${userId},${at}) ON CONFLICT (user_id) DO UPDATE SET last_login_at = GREATEST(plugin_user_last_seen.logins.last_login_at,EXCLUDED.last_login_at)`;
        },
        { maxWait: 500, timeout: 1500 },
      );
    } catch {
      this.warn();
    }
  }
  private async optionalRead<T>(
    read: (tx: Tx) => Promise<T>,
  ): Promise<T | null> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SET LOCAL lock_timeout = '800ms'`;
          await tx.$executeRaw`SET LOCAL statement_timeout = '2000ms'`;
          await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext('tyravex.user-last-seen.lifecycle'))::text`;
          if (!(await this.active(tx))) return null;
          return read(tx);
        },
        { maxWait: 1000, timeout: 5000 },
      );
    } catch {
      this.warn();
      return null;
    }
  }
  async page<T extends { id: number }>(
    input: LastSeenPageInput,
    permissions: readonly string[],
    loadUsers: (tx: Tx, ids: number[]) => Promise<T[]>,
  ): Promise<LastSeenPage<T> | null> {
    if (!mayReadLastSeen(permissions)) return null;
    return this.optionalRead(async (tx) => {
      const where = lastSeenWhere(input);
      const [count] = await tx.$queryRaw<
        Array<{ total: bigint }>
      >`SELECT count(*)::bigint AS total FROM "User" u LEFT JOIN plugin_user_last_seen.logins l ON l.user_id=u."id" WHERE ${where}`;
      const rows = await tx.$queryRaw<
        LoginRow[]
      >`SELECT u."id" AS user_id,l.last_login_at FROM "User" u LEFT JOIN plugin_user_last_seen.logins l ON l.user_id=u."id" WHERE ${where} ORDER BY ${lastSeenOrder(input.sort)} LIMIT ${input.limit} OFFSET ${(input.page - 1) * input.limit}`;
      const users = rows.length
        ? await loadUsers(
            tx,
            rows.map((row) => row.user_id),
          )
        : [];
      const byId = new Map(users.map((user) => [user.id, user]));
      return {
        total: Number(count?.total ?? 0),
        items: rows.flatMap((row) => {
          const user = byId.get(row.user_id);
          return user
            ? [
                {
                  ...user,
                  lastLoginAt: row.last_login_at?.toISOString() ?? null,
                },
              ]
            : [];
        }),
      };
    });
  }
  async detail(
    userId: number,
    permissions: readonly string[],
  ): Promise<{ lastLoginAt: string | null } | null> {
    if (!mayReadLastSeen(permissions)) return null;
    return this.optionalRead(async (tx) => {
      const [row] = await tx.$queryRaw<
        LoginRow[]
      >`SELECT user_id,last_login_at FROM plugin_user_last_seen.logins WHERE user_id=${userId}`;
      return { lastLoginAt: row?.last_login_at?.toISOString() ?? null };
    });
  }
}
