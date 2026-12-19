/** Host-reviewed definitions. Remote catalog claims never select code, SQL or filesystem roots. */
const definitions = Object.freeze({
  "auth-discord": Object.freeze({ id:"tyravex.auth-discord",schema:"plugin_auth_discord",permissions:[],roleTemplates:[],migrations:["001_initial"],compatibleInstalledVersions:[] }),
  "auth-google": Object.freeze({ id:"tyravex.auth-google",schema:"plugin_auth_google",permissions:[],roleTemplates:[],migrations:["001_initial"],compatibleInstalledVersions:[] }),
  "support-center": Object.freeze({
    id: "tyravex.support-center", schema: "plugin_support_center",
    permissions: ["support:read", "support:manage", "support:access"],
    roleTemplates: [{ name: "Support", permissions: ["support:read", "support:manage"] }],
    migrations: ["001_initial", "002_managed_roles", "003_workflow", "004_reliability"],
    compatibleInstalledVersions: ["0.4.0", "0.3.2", "0.3.1"],
  }),
  "discord-notifications": Object.freeze({
    id: "tyravex.discord-notifications", schema: "plugin_discord_notifications",
    permissions: ["discord:manage"], roleTemplates: [], migrations: ["001_initial"],
    compatibleInstalledVersions: [],
  }),
  "user-last-seen": Object.freeze({
    id: "tyravex.user-last-seen", schema: "plugin_user_last_seen",
    permissions: ["user-last-seen:read"], roleTemplates: [], migrations: ["001_initial"],
    compatibleInstalledVersions: ["0.2.0", "0.1.1", "0.1.0"],
  }),
});
function definition(value) {
  const key = Object.keys(definitions).find((key) => key === value || definitions[key].id === value);
  if (!key) throw new Error(`Unsupported native plugin: ${value}`);
  return {
    ...definitions[key], key,
    path: `integrations/${key}`,
    localesPath: `apps/frontend/src/plugins/${key}/locales`,
    backendManifestPath: `apps/backend/src/plugins/${key}/plugin.manifest.json`,
    frontendManifestPath: `apps/frontend/src/plugins/${key}/plugin.manifest.json`,
  };
}
module.exports = { definitions, definition };
