import { Link } from "react-router-dom";
import { useAuthStore } from "@/app/store/auth.store";
import { useSupportTranslation } from "@/plugins/support-center/runtime/lib/useSupportTranslation";
import { SupportPluginCard } from "@/plugins/support-center/runtime/components/SupportPluginCard";
import { PluginRoleBindingPanel } from "@/plugins/support-center/runtime/components/PluginRoleBindingPanel";
import type { PluginRoleContext } from "@/features/plugins/sdk/frontend-plugin";
import type { NativeMarketplacePlugin } from "@shared/types";
import type { PluginRecord } from "@/features/plugins/api/pluginsApi";
export function MarketplaceCard({ plugin }: {
    plugin: NativeMarketplacePlugin;
}) { return <SupportPluginCard publication={plugin} compact/>; }
export function Details() { return <PluginRoleBindingPanel />; }
export function ExtraActions({ plugin }: {
    plugin: PluginRecord;
}) { const { t } = useSupportTranslation(); const actor = useAuthStore(s => s.user); return plugin.status === "INSTALLED" && actor?.permissions.includes("support:read") ? <Link to="/admin/support" className="rounded-xl border border-border-subtle px-4 py-2 text-sm">{t("open")}</Link> : null; }
export function RoleHint({ role, location }: {
    role: PluginRoleContext;
    location: "list" | "assignment";
}) {
    const { t } = useSupportTranslation();
    const actor = useAuthStore(s => s.user);
    if (location === "list")
        return !role.management && role.name === "Support" && role.permissions.some(p => p.name.startsWith("support:")) ? <Link to="/admin/plugins/tyravex.support-center" className="mt-2 block text-xs text-amber-300">{t("roleBindingNeeded")}</Link> : null;
    if (role.name !== "Support" || ["support:read", "support:manage", "support:access"].every(name => role.permissions.some(p => p.name === name)))
        return null;
    return <p className="mt-3 text-xs text-amber-300">{t(["support:read", "support:manage"].every(name => role.permissions.some(p => p.name === name)) ? "ticketRoleAccessOptional" : "ticketRoleMissing")}{" "}{actor?.permissions.includes("role:manage") && <Link className="underline" to={`/admin/roles/${encodeURIComponent(role.id)}/edit`}>{t("configureRole")}</Link>}</p>;
}
