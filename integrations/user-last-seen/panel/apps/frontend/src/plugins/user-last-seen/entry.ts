import { lazy } from "react";
import { userLastSeenPlugin, userLastSeenTranslations } from "./manifest";
import { USER_LAST_SEEN_PERMISSION, USER_LAST_SEEN_NAMESPACE, USER_LAST_SEEN_FILTERS } from "./contracts";
import type { FrontendPluginDefinition } from "@/features/plugins/sdk/frontend-plugin";
const Filters = lazy(() => import("./extensions").then(m => ({ default: m.Filters })));
const Heading = lazy(() => import("./extensions").then(m => ({ default: m.Heading })));
const Cell = lazy(() => import("./extensions").then(m => ({ default: m.Cell })));
export const frontendPlugin: FrontendPluginDefinition = {
    manifest: userLastSeenPlugin, translations: userLastSeenTranslations,
    userList: { id: userLastSeenPlugin.id, canUse: actor => !!actor?.permissions.includes("user:read") && actor.permissions.includes(USER_LAST_SEEN_PERMISSION), available: response => !!response && typeof response === "object" && "userLastSeenEnabled" in response && response.userLastSeenEnabled === true,
        params: state => ({ ...state.lastSeen && state.lastSeen !== "all" && USER_LAST_SEEN_FILTERS.includes(state.lastSeen as typeof USER_LAST_SEEN_FILTERS[number]) ? { lastSeen: state.lastSeen } : {}, ...state.lastSeenSort === "asc" || state.lastSeenSort === "desc" ? { lastSeenSort: state.lastSeenSort } : {} }),
        unavailable: error => ["USER_LAST_SEEN_UNAVAILABLE", "USER_LAST_SEEN_READ_REQUIRED", "USER_LAST_SEEN_PERMISSION_REQUIRED"].includes(typeof error === "string" ? error : ""), Filters, Heading, Cell, Details: lazy(() => import("./extensions").then(m => ({ default: m.Details }))) },
    roles: { groups: [{ id: "user-last-seen", permissions: [USER_LAST_SEEN_PERMISSION], label: t => t("title", { ns: USER_LAST_SEEN_NAMESPACE }) }], permission: (name, t) => name === USER_LAST_SEEN_PERMISSION ? { known: true, label: t("permission_read", { ns: USER_LAST_SEEN_NAMESPACE }), description: t("permissionHelp", { ns: USER_LAST_SEEN_NAMESPACE }) } : undefined },
    MarketplaceCard: lazy(() => import("./marketplace").then(m => ({ default: m.MarketplaceCard }))), Preview: lazy(() => import("@/plugins/user-last-seen/runtime/components/UserLastSeenPreview").then(m => ({ default: m.UserLastSeenPreview }))), previewTitle: t => t("previewTitle", { ns: USER_LAST_SEEN_NAMESPACE }),
};
