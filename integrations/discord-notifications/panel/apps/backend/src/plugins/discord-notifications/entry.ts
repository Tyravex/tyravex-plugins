import type { BackendPluginEntry } from '@/modules/plugins/sdk/backend-plugin';
import { discordDefinition } from './definition';
import { discordChannelAvailability } from './runtime/events/channel-availability';
export const backendPlugin: BackendPluginEntry = {
  definition: discordDefinition,
  hooks: ({ prisma }) => ({
    notifications: {
      channel: 'discord',
      availableFor: (ids, audience) =>
        discordChannelAvailability(prisma, ids, audience),
    },
  }),
};
