import type { BackendPluginEntry } from '@/modules/plugins/sdk/backend-plugin';
import { createOAuthProvider } from '@/modules/auth/methods/providers/oauth-provider';
import { definition } from './definition';
export const backendPlugin: BackendPluginEntry = {
  definition,
  hooks: ({ prisma }) => ({
    authentication: createOAuthProvider(prisma, {
      id: 'tyravex.auth-google',
      name: 'Google',
      schema: 'plugin_auth_google',
      server: {
        issuer: 'https://accounts.google.com',
        authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
        token_endpoint: 'https://oauth2.googleapis.com/token',
        jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
      },
      scopes: 'openid email profile',
      oidc: true,
    }),
  }),
};
