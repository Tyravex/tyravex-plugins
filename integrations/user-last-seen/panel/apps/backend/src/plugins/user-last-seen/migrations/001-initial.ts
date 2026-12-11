/** Static, reviewed SQL. Installation is explicit; authentication never creates this schema. */
export const userLastSeenInitialMigration = [
  `CREATE SCHEMA IF NOT EXISTS plugin_user_last_seen`,
  `CREATE TABLE IF NOT EXISTS plugin_user_last_seen.migrations (
    id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE plugin_user_last_seen.logins (
    user_id integer PRIMARY KEY REFERENCES public."User"(id) ON DELETE CASCADE,
    last_login_at timestamptz NOT NULL
  )`,
  `CREATE INDEX user_last_seen_logins_recent ON plugin_user_last_seen.logins(last_login_at DESC, user_id ASC)`,
] as const;
