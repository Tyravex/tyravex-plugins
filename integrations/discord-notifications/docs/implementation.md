# Implementation and operating model

## Ownership and installation

The canonical package lives in `tyravex-plugins/integrations/discord-notifications`. Both application manifests and all English, Polish and German translations are packaged with it. Reviewed host composition is required. Remote catalogs cannot select code or SQL. Installation uses the generic native plugin lifecycle and adds only an isolated PostgreSQL schema; the host Prisma schema is unchanged.

The preview uses sample data and never calls plugin APIs, queues tasks or sends messages. It supports template edits, event selection, field ordering, default templates and simulated delivery history. It does not claim that a real Discord message has been delivered.

## Access and secrets

Personal connections belong to their creator and require explicitly selected accessible services. Administrative connections additionally require `discord:manage` and `system:read`. Delivery authorization is rechecked immediately before sending, including event-specific read permissions. Revoked service membership or disabled accounts cancel pending deliveries. The plugin cannot grant service permissions.

Webhook URLs accept only HTTPS Discord webhook endpoints, reject credentials, redirects and arbitrary destinations, and are encrypted with the host secret vault using the connection ID as context. API responses contain only `hasWebhook`; URLs and tokens are never returned or written to audit metadata. Images are HTTPS public URLs loaded by Discord or the preview browser, not fetched by the backend. Templates support a fixed list of variables and never evaluate expressions or access raw event payloads. Mentions are disabled in every outgoing message.

## Queue and recovery

A worker runs independently of browser requests while the backend is active. PostgreSQL stores pending deliveries; multiple backend instances coordinate with advisory locks and row locks. This plugin worker is not a separate host daemon: it resumes its durable queue after a backend restart.

The feed projects only safe metadata from completed operations, backups and structured notifications. Installation starts the notification cursor at the current position. Old events are not replayed. Deduplication prevents repeated delivery for the same connection and event. Updating a destination or template cancels its pending items. Disabling the plugin disables connections and cancels pending deliveries. Re-enabling requires deliberately enabling the saved connections again.

Only a Discord 200 response with a valid message ID is recorded as delivered. HTTP 429 responses are retried at the bounded server delay, at most five attempts. Timeouts, uncertain server responses and interrupted sends become `UNKNOWN` and are never retried automatically: duplicate messages must not be hidden behind a false success result. History displays this distinction. Tests explicitly require confirmation and return a queued status, not delivery success.

## Limits

- Five personal connections per account; ten administrative connections per panel.
- At most 50 selected services per connection, 200 choices in the initial selector.
- Five test requests per account per 15 minutes; 500 event deliveries per connection per rolling day.
- One active send per connection; five-second worker ticks; four-second HTTP deadline.
- Events older than 24 hours are skipped; terminal history is retained for 30 days, deduplication keys for three days.
- History is paginated in groups of 25; status filtering applies to the loaded page.

Limits and retention are currently fixed and documented, not editable switches. No arbitrary webhook providers, attachments, incoming Discord commands, bot hosting or general-purpose event payload export are implemented.
