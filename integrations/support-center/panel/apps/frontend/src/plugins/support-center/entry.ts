import { lazy } from "react";
import { supportCenterPlugin, supportCenterTranslations } from "./manifest";
import { supportNotification } from "./notification";
import type { FrontendPluginDefinition } from "@/features/plugins/sdk/frontend-plugin";
import { supportRoutes } from "./routes";
export const frontendPlugin: FrontendPluginDefinition = {
    manifest: supportCenterPlugin, translations: supportCenterTranslations, routes: supportRoutes,
    adminAccessPermissions: ["support:read"], Sidebar: lazy(() => import("@/plugins/support-center/runtime/components/SupportNavigationLink").then(m => ({ default: m.SupportNavigationLink }))),
    service: { Action: lazy(() => import("@/plugins/support-center/runtime/components/ServiceSupportAction").then(m => ({ default: m.ServiceSupportAction }))), Banner: lazy(() => import("@/plugins/support-center/runtime/components/ServiceSupportAccessBanner").then(m => ({ default: m.ServiceSupportAccessBanner }))) },
    roles: { groups: [{ id: "support", permissions: supportCenterPlugin.permissions, label: t => t("title", { ns: supportCenterPlugin.translations.namespace }), Status: lazy(() => import("@/plugins/support-center/runtime/components/SupportPermissionStatus").then(m => ({ default: m.SupportPermissionStatus }))) }],
        permission: (name, t) => supportCenterPlugin.permissions.includes(name) ? { known: true, label: t(`permission_${name.split(":")[1]}`, { ns: supportCenterPlugin.translations.namespace }), description: t("permissionHelp", { ns: supportCenterPlugin.translations.namespace }) } : undefined,
        Badges: lazy(() => import("@/plugins/support-center/runtime/components/PluginRoleBadges").then(m => ({ default: m.PluginRoleBadges }))), Hint: lazy(() => import("./extensions").then(m => ({ default: m.RoleHint }))), protectionHelp: t => t("roleProtectionHelp", { ns: supportCenterPlugin.translations.namespace }) },
    notification: supportNotification,
    error: (code, t) => code.startsWith("SUPPORT_") || code.startsWith("TICKET_ROLE_") || /^PLUGIN_ROLE_(DELETE|NAME)_PROTECTED$/.test(code) ? t(code, { ns: supportCenterPlugin.translations.namespace }) : undefined,
    MarketplaceCard: lazy(() => import("./extensions").then(m => ({ default: m.MarketplaceCard }))), Details: lazy(() => import("./extensions").then(m => ({ default: m.Details }))), extraActions: lazy(() => import("./extensions").then(m => ({ default: m.ExtraActions }))), previewLink: { href: "/admin/plugins/local/support-center/preview", label: t => t("preview", { ns: supportCenterPlugin.translations.namespace }) },
};
