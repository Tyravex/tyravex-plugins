export const initialMigration = [
  `CREATE SCHEMA IF NOT EXISTS plugin_discord_notifications`,
  `CREATE TABLE IF NOT EXISTS plugin_discord_notifications.migrations (id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE plugin_discord_notifications.connections (
 id uuid PRIMARY KEY, user_id integer NOT NULL REFERENCES public."User"(id) ON DELETE CASCADE,
 name varchar(64) NOT NULL, scope text NOT NULL CHECK(scope IN ('personal','admin')), enabled boolean NOT NULL DEFAULT false,
 language text NOT NULL CHECK(language IN ('en','pl','de')), service_ids text[] NOT NULL CHECK(cardinality(service_ids)<=50), events text[] NOT NULL,
 template jsonb NOT NULL, encrypted_url text NOT NULL, version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX discord_connections_owner ON plugin_discord_notifications.connections(user_id,scope,created_at DESC)`,
  `CREATE TABLE plugin_discord_notifications.deliveries (
 id uuid PRIMARY KEY, connection_id uuid NOT NULL REFERENCES plugin_discord_notifications.connections(id) ON DELETE CASCADE,
 source_key text NOT NULL, event jsonb NOT NULL, connection_version integer NOT NULL, status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','SENDING','DELIVERED','FAILED','UNKNOWN','CANCELLED')),
 attempts integer NOT NULL DEFAULT 0, code varchar(64), due_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
 UNIQUE(connection_id,source_key))`,
  `CREATE INDEX discord_deliveries_due ON plugin_discord_notifications.deliveries(status,due_at)`,
  `CREATE INDEX discord_deliveries_connection ON plugin_discord_notifications.deliveries(connection_id,created_at DESC)`,
  `CREATE TABLE plugin_discord_notifications.feed_state (id integer PRIMARY KEY CHECK(id=1), notification_cursor integer NOT NULL, installed_at timestamptz NOT NULL DEFAULT now())`,
  `INSERT INTO plugin_discord_notifications.feed_state(id,notification_cursor) SELECT 1,COALESCE(MAX(id),0) FROM public."Notification"`,
  `CREATE TABLE plugin_discord_notifications.seen (source_key text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE INDEX discord_seen_age ON plugin_discord_notifications.seen(created_at)`,
] as const;
