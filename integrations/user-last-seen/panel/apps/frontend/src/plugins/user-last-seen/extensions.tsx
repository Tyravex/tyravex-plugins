import type { AdminUser } from "@shared/types";
import type { PluginQueryState } from "@/features/plugins/sdk/frontend-plugin";
import type { UserLastSeenFilter, UserLastSeenSort, UserLastSeenUserFields } from "./contracts";
import { UserLastSeenFilters } from "@/plugins/user-last-seen/runtime/components/UserLastSeenFilters";
import { LastLoginAt } from "@/plugins/user-last-seen/runtime/components/LastLoginAt";
import { useUserLastSeenTranslation } from "@/plugins/user-last-seen/runtime/lib/useUserLastSeenTranslation";
export function Filters({ state, onChange, disabled }: {
    state: PluginQueryState;
    onChange: (value: PluginQueryState) => void;
    disabled: boolean;
}) { return <UserLastSeenFilters value={(state.lastSeen ?? "all") as UserLastSeenFilter} sort={state.lastSeenSort as UserLastSeenSort | undefined} onChange={lastSeen => onChange({ ...state, lastSeen })} onSortChange={lastSeenSort => onChange({ ...state, lastSeenSort })} disabled={disabled}/>; }
export function Heading({ state }: {
    state: PluginQueryState;
}) { const { t } = useUserLastSeenTranslation(); return <th scope="col" className="px-4 py-4" aria-sort={state.lastSeenSort === "asc" ? "ascending" : state.lastSeenSort === "desc" ? "descending" : "none"}>{t("column")}</th>; }
export function Cell({ user }: {
    user: AdminUser;
}) { return <LastLoginAt value={(user as AdminUser & UserLastSeenUserFields).lastLoginAt}/>; }
export function Details({ user }: {
    user: AdminUser;
}) { const { t } = useUserLastSeenTranslation(); return Object.prototype.hasOwnProperty.call(user, "lastLoginAt") ? <div className="sm:col-span-2"><dt className="text-sm text-text-secondary">{t("column")}</dt><dd className="mt-1"><Cell user={user}/><p className="mt-2 text-xs text-text-secondary">{t("meaning")}</p></dd></div> : null; }
