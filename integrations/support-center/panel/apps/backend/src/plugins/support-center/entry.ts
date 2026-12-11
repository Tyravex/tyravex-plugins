import { ForbiddenException } from '@nestjs/common';
import { supportCenterDefinition } from './definition';
import { readSupportRoleBindings } from './lifecycle/support-role-management.service';
import {
  authorizeSupportWorkspace,
  lockSupportPlugin,
  type SupportWorkspaceAccess,
  type StoredSupportWorkspaceAccess,
} from './runtime/access/support-access.policy';
import {
  finishSupportOperation,
  lockSupportAuditPlugin,
} from './runtime/access/support-operation-audit';
import type {
  BackendPluginEntry,
  DelegatedWorkspaceAccess,
} from '@/modules/plugins/sdk/backend-plugin';

function context(access: DelegatedWorkspaceAccess): SupportWorkspaceAccess {
  const { ticketId, grantId } = access.data;
  if (
    ![ticketId, grantId].every(
      (id) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id),
    )
  )
    throw new ForbiddenException('SUPPORT_ACCESS_INVALID');
  return { ticketId: ticketId as string, grantId: grantId as string };
}
export const backendPlugin: BackendPluginEntry = {
  definition: supportCenterDefinition,
  roleBindings: readSupportRoleBindings,
  hooks: () => ({
    workspace: {
      restoreLegacy(envelope) {
        if (!envelope.support) return undefined;
        const legacy = JSON.parse(
          envelope.support,
        ) as StoredSupportWorkspaceAccess;
        const access = {
          providerId: supportCenterDefinition.manifest.id,
          data: { ticketId: legacy.ticketId, grantId: legacy.grantId },
          ownerId: legacy.ownerId,
          auditVersion: legacy.auditVersion,
        };
        context(access);
        if (!Number.isSafeInteger(access.ownerId) || access.ownerId <= 0)
          throw new ForbiddenException('SUPPORT_ACCESS_INVALID');
        return access;
      },
      lock: (tx, auditOnly) =>
        auditOnly ? lockSupportAuditPlugin(tx) : lockSupportPlugin(tx),
      authorize: (
        tx,
        actorId,
        serviceId,
        operation,
        args,
        access,
        record,
        requestId,
      ) =>
        authorizeSupportWorkspace(
          tx,
          actorId,
          serviceId,
          operation,
          args,
          context(access),
          record,
          requestId,
        ),
      finish: finishSupportOperation,
      projectionPermissions: () => ['service:view'],
    },
  }),
};
