import { createInstance } from "i18next";
import type { UserLastSeenUserFields, UserLastSeenResponseFields } from "../../contracts";
import type { AdminUser, UsersResponse } from "@shared/types";
import type { User } from "@/entities/User";
import {
  userLastSeenPlugin,
  userLastSeenTranslations,
} from "@/plugins/user-last-seen/manifest";
import { registerFunctionalPluginResources } from "@/shared/i18n/functionalPluginResources";

export const actor = (
  permissions: string[] = ["user:read", "user-last-seen:read"],
): User => ({
  id: 1,
  username: "admin",
  email: "admin@example.test",
  roles: ["Owner"],
  permissions,
  avatar: null,
  language: "en",
  createdAt: "2026-01-01T00:00:00Z",
});
export const account = (lastLoginAt?: string | null): AdminUser & UserLastSeenUserFields => ({
  id: 42,
  username: "example",
  email: "example@example.test",
  firstName: null,
  lastName: null,
  isActive: true,
  language: "en",
  createdAt: "2026-01-01T00:00:00Z",
  roles: [],
  _count: { services: 0 },
  ...(lastLoginAt !== undefined ? { lastLoginAt } : {}),
});
export const users = (enabled = true): UsersResponse & UserLastSeenResponseFields => ({
  items: [account(enabled ? "2026-12-01T12:00:00Z" : undefined)],
  page: 1,
  limit: 10,
  pages: 4,
  total: 40,
  ...(enabled ? { userLastSeenEnabled: true } : {}),
});
export async function pluginI18n(language = "en") {
  const instance = createInstance();
  await instance.init({
    lng: language,
    fallbackLng: false,
    resources: { [language]: { translation: { common: { close: "Close" } } } },
  });
  registerFunctionalPluginResources(
    instance,
    userLastSeenPlugin,
    userLastSeenTranslations,
  );
  return instance;
}
