import { userLastSeenManifest } from './manifest';
import { userLastSeenInitialMigration } from './migrations/001-initial';
import type { NativePluginDefinition } from '@/modules/plugins/functional/native-plugin-definition';

export const userLastSeenDefinition: NativePluginDefinition = {
  manifest: userLastSeenManifest,
  initialMigration: userLastSeenInitialMigration,
  requireCompiledVersion: true,
  async removeData(tx) {
    // No CASCADE: foreign dependencies or unexpected objects abort the entire uninstall transaction.
    await tx.$executeRawUnsafe(
      'DROP TABLE IF EXISTS plugin_user_last_seen.logins, plugin_user_last_seen.migrations RESTRICT',
    );
    await tx.$executeRawUnsafe('DROP SCHEMA plugin_user_last_seen RESTRICT');
  },
};
