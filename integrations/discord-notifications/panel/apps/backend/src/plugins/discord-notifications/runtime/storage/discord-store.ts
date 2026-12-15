import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "@/prisma/prisma.service";
import {
  PLUGIN_ID,
  type Connection,
  type Delivery,
} from "../../contracts/types";
export interface StoredConnection {
  id: string;
  user_id: number;
  version: number;
  name: string;
  scope: Connection["scope"];
  enabled: boolean;
  language: Connection["language"];
  service_ids: string[];
  events: Connection["events"];
  template: Connection["template"];
  encrypted_url: string;
  created_at: Date;
}
export const projectConnection = (r: StoredConnection): Connection => ({
  id: r.id,
  version: r.version,
  name: r.name,
  scope: r.scope,
  enabled: r.enabled,
  language: r.language,
  serviceIds: r.service_ids,
  events: r.events,
  template: r.template,
  hasWebhook: !!r.encrypted_url,
  createdAt: r.created_at.toISOString(),
});
export interface StoredDelivery {
  id: string;
  connection_id: string;
  connection_version: number;
  connection_name?: string;
  event: Delivery["event"];
  status: Delivery["status"];
  attempts: number;
  code: string | null;
  created_at: Date;
  finished_at: Date | null;
}
export const projectDelivery = (r: StoredDelivery): Delivery => ({
  id: r.id,
  connectionId: r.connection_id,
  connectionName: r.connection_name,
  event: r.event,
  status: r.status,
  attempts: r.attempts,
  code: r.code,
  createdAt: r.created_at.toISOString(),
  finishedAt: r.finished_at?.toISOString() ?? null,
});
@Injectable()
export class DiscordStore {
  constructor(readonly prisma: PrismaService) {}
  async enabled(db: Prisma.TransactionClient = this.prisma) {
    const plugin = await db.plugin.findUnique({
      where: { id: PLUGIN_ID },
      select: { status: true, version: true, storagePath: true },
    });
    if (
      plugin?.status !== "INSTALLED" ||
      plugin.version !== "0.1.0" ||
      plugin.storagePath !== `native/${PLUGIN_ID}`
    )
      return false;
    const rows = await db.$queryRaw<
      { ready: boolean }[]
    >`SELECT to_regclass('plugin_discord_notifications.connections') IS NOT NULL AS ready`;
    return rows[0]?.ready === true;
  }
  async transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtext(${PLUGIN_ID + ".lifecycle"}))::text`;
        if (!(await this.enabled(tx)))
          throw new ServiceUnavailableException("DISCORD_PLUGIN_UNAVAILABLE");
        return work(tx);
      },
      { timeout: 15000 },
    );
  }
}
