import type { BackendPluginEntry } from '@/modules/plugins/sdk/backend-plugin';
import {
  createOAuthProvider,
  boundedOAuthFetch,
} from '@/modules/auth/methods/providers/oauth-provider';
import { definition } from './definition';
export const backendPlugin: BackendPluginEntry = {
  definition,
  hooks: ({ prisma }) => ({
    authentication: createOAuthProvider(prisma, {
      id: 'tyravex.auth-discord',
      name: 'Discord',
      schema: 'plugin_auth_discord',
      server: {
        issuer: 'https://discord.com',
        authorization_endpoint: 'https://discord.com/oauth2/authorize',
        token_endpoint: 'https://discord.com/api/oauth2/token',
      },
      scopes: 'identify email',
      oidc: false,
      async identity(accessToken) {
        const response = await boundedOAuthFetch(
          'https://discord.com/api/v10/users/@me',
          { headers: { authorization: 'Bearer ' + accessToken } },
        );
        if (!response.ok) throw new Error('DISCORD_IDENTITY_UNAVAILABLE');
        const data = (await response.json()) as {
          id?: unknown;
          email?: unknown;
          verified?: unknown;
        };
        if (
          typeof data.id !== 'string' ||
          !/^\d{5,25}$/.test(data.id) ||
          typeof data.email !== 'string' ||
          data.verified !== true
        )
          throw new Error('DISCORD_IDENTITY_UNVERIFIED');
        return { subject: data.id, label: data.email.slice(0, 120) };
      },
    }),
  }),
};
