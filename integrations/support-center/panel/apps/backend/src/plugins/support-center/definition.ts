import { supportCenterManifest } from './manifest';
import { supportCenterInitialMigration } from './migrations/001-initial';
import {
  applyManagedRoleMigration,
  applySupportReliabilityMigration,
  applySupportWorkflowMigration,
} from './lifecycle/support-migrations';
import { registerSupportRoleTemplates } from './lifecycle/support-role-templates';
import type { NativePluginDefinition } from '@/modules/plugins/functional/native-plugin-definition';
import type { Prisma } from '@prisma/client';

const revokeConsent = async (tx: Prisma.TransactionClient) => {
  await tx.$executeRaw`UPDATE plugin_support_center.grants SET status = 'REVOKED' WHERE status IN ('PENDING','ACTIVE')`;
};

export const supportCenterDefinition: NativePluginDefinition = {
  manifest: supportCenterManifest,
  initialMigration: supportCenterInitialMigration,
  requireCompiledVersion: true,
  async migrate(tx) {
    await applyManagedRoleMigration(tx);
    await applySupportWorkflowMigration(tx);
    await applySupportReliabilityMigration(tx);
  },
  async afterInstall(tx) {
    // Retained data must not reactivate old grants after a reinstall.
    await revokeConsent(tx);
    await registerSupportRoleTemplates(tx, supportCenterManifest);
  },
  onDisable: revokeConsent,
  beforeUninstall: revokeConsent,
  async removeData(tx) {
    await tx.$executeRawUnsafe(
      'DROP TRIGGER IF EXISTS support_archive_service ON public."Service"',
    );
    await tx.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS plugin_support_center.archive_service()',
    );
    // RESTRICT protects dependencies added outside the host-reviewed plugin objects.
    await tx.$executeRawUnsafe(
      'DROP TABLE IF EXISTS plugin_support_center.mutation_receipts, plugin_support_center.rate_limits, plugin_support_center.reads, plugin_support_center.managed_roles, plugin_support_center.events, plugin_support_center.grants, plugin_support_center.messages, plugin_support_center.tickets, plugin_support_center.migrations',
    );
    await tx.$executeRawUnsafe(
      'DROP FUNCTION IF EXISTS plugin_support_center.snapshot_service()',
    );
    await tx.$executeRawUnsafe('DROP SCHEMA plugin_support_center RESTRICT');
  },
};
