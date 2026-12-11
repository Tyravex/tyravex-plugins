export const USER_LAST_SEEN_PLUGIN_ID = "tyravex.user-last-seen";
export const USER_LAST_SEEN_NAMESPACE = "plugin.tyravex.user-last-seen";
export const USER_LAST_SEEN_PERMISSION = "user-last-seen:read";

export const USER_LAST_SEEN_FILTERS = [
  "all",
  "unknown",
  "inactive7",
  "inactive30",
  "inactive90",
] as const;

export type UserLastSeenFilter = (typeof USER_LAST_SEEN_FILTERS)[number];
export type UserLastSeenSort = "asc" | "desc";

export interface UserLastSeenListOptions {
  lastSeen?: UserLastSeenFilter;
  lastSeenSort?: UserLastSeenSort;
}

/** Optional transport extension owned and authorized by this plugin. */
export interface UserLastSeenUserFields { lastLoginAt?: string | null; }
export interface UserLastSeenResponseFields { userLastSeenEnabled?: boolean; }
