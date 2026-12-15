# Discord Notifications

Optional native Tyravex plugin. Message templates, translations, database migrations and the delivery worker belong to this package. The panel loads a reviewed source mirror through its plugin SDK.

The interactive preview works without installation or network deliveries. Open `/admin/plugins/discord-notifications/preview` as an administrator with `plugin:read`. The Plugins page also exposes this preview. Demo changes are stored only in React state and disappear on reload.

Installation is explicit: the panel's native plugin installer creates the `plugin_discord_notifications` PostgreSQL schema and registers `discord:manage` for the existing Owner role. Compiling this package does not create database tables or activate notifications.

After installation, users configure personal connections at `/settings/discord-notifications`. Administrators with both `discord:manage` and `system:read` configure panel alerts at `/admin/plugins/discord-notifications`. A webhook must be saved and enabled before a confirmed test can be queued.

See [implementation details](docs/implementation.md) for security, limits and delivery guarantees. No Discord bot process or gateway connection is required.
