/** Installation is explicit; login never creates provider storage. */
export const initialMigration = [
  'CREATE SCHEMA IF NOT EXISTS plugin_auth_discord',
  'CREATE TABLE IF NOT EXISTS plugin_auth_discord.migrations (id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())',
  "CREATE TABLE plugin_auth_discord.configuration (id integer PRIMARY KEY CHECK(id=1),enabled boolean NOT NULL DEFAULT false,client_id varchar(255) NOT NULL DEFAULT '',encrypted_secret text NOT NULL DEFAULT '',revision integer NOT NULL DEFAULT 0 CHECK(revision>=0))",
  'INSERT INTO plugin_auth_discord.configuration (id) VALUES (1)',
] as const;
