import { lastSeenOptions } from './runtime/user-last-seen.policy';
import { UserLastSeenService } from './runtime/user-last-seen.service';
import { userLastSeenDefinition } from './definition';
import type { BackendPluginEntry } from '@/modules/plugins/sdk/backend-plugin';

export const backendPlugin: BackendPluginEntry = {
  definition: userLastSeenDefinition,
  hooks({ prisma }) {
    const service = new UserLastSeenService(prisma);
    return {
      loginSuccess: (userId, at) => service.recordSuccessfulLogin(userId, at),
      users: {
        queryKeys: ['lastSeen', 'lastSeenSort'],
        fields: ['lastLoginAt'],
        metadataFields: ['userLastSeenEnabled'],
        validate(query, permissions) {
          lastSeenOptions(query, permissions);
        },
        async page(input) {
          const options = lastSeenOptions(input.query, input.permissions);
          const result = await service.page(
            { ...options, ...input },
            input.permissions,
            (tx, ids) => input.loadUsers(tx, ids),
          );
          return result
            ? { ...result, metadata: { userLastSeenEnabled: true } }
            : null;
        },
        detail: (userId, permissions) => service.detail(userId, permissions),
      },
    };
  },
};
