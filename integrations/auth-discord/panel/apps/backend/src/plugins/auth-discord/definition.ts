import type { NativePluginDefinition } from '@/modules/plugins/functional/native-plugin-definition';
import { providerManifest } from './manifest';
import { initialMigration } from './migrations/001-initial';
export const definition: NativePluginDefinition = {
  manifest: providerManifest,
  initialMigration,
  requireCompiledVersion: true,
  async onDisable(tx) {
    await tx.$executeRawUnsafe(
      'UPDATE plugin_auth_discord.configuration SET enabled=false,revision=revision+1',
    );
  },
  async removeData(tx) {
    // Host identity bindings deliberately survive uninstall; no account or credential is deleted here.
    await tx.$executeRawUnsafe(
      'DROP TABLE plugin_auth_discord.configuration, plugin_auth_discord.migrations RESTRICT',
    );
    await tx.$executeRawUnsafe('DROP SCHEMA plugin_auth_discord RESTRICT');
  },
};
