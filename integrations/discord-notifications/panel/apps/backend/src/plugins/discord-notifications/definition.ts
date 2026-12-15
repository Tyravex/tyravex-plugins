import type { NativePluginDefinition } from "@/modules/plugins/functional/native-plugin-definition";
import { discordManifest } from "./manifest";
import { initialMigration } from "./migrations/001-initial";
export const discordDefinition: NativePluginDefinition = {
  manifest: discordManifest,
  initialMigration,
  requireCompiledVersion: true,
  async onDisable(tx) {
    await tx.$executeRaw`UPDATE plugin_discord_notifications.connections SET enabled=false,version=version+1`;
    await tx.$executeRaw`UPDATE plugin_discord_notifications.deliveries SET status='CANCELLED',code='PLUGIN_DISABLED',finished_at=now() WHERE status='PENDING'`;
  },
  async removeData(tx) {
    await tx.$executeRawUnsafe(
      "DROP TABLE plugin_discord_notifications.deliveries,plugin_discord_notifications.connections,plugin_discord_notifications.feed_state,plugin_discord_notifications.seen,plugin_discord_notifications.migrations RESTRICT",
    );
    await tx.$executeRawUnsafe(
      "DROP SCHEMA plugin_discord_notifications RESTRICT",
    );
  },
};
