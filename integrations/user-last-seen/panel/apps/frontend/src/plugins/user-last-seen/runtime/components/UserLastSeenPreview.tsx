import { useMemo, useState } from "react";
import type { UserLastSeenFilter, UserLastSeenSort } from "@/plugins/user-last-seen/contracts";
import { LastLoginAt } from "./LastLoginAt";
import { UserLastSeenFilters } from "./UserLastSeenFilters";
import { useUserLastSeenTranslation } from "../lib/useUserLastSeenTranslation";

/** Local examples are isolated from the real user list and every account API. */
export function UserLastSeenPreview() {
  const { t } = useUserLastSeenTranslation();
  const [now] = useState(Date.now);
  const [filter, setFilter] = useState<UserLastSeenFilter>("all");
  const [sort, setSort] = useState<UserLastSeenSort>();
  const rows = useMemo(
    () => [
      { name: "Alex (demo)", date: new Date(now - 2 * 3600000).toISOString() },
      {
        name: "Morgan (demo)",
        date: new Date(now - 12 * 86400000).toISOString(),
      },
      { name: "Taylor (demo)", date: null },
      {
        name: "Sam (demo)",
        date: new Date(now - 100 * 86400000).toISOString(),
      },
    ],
    [now],
  );
  const shown = rows.filter(
    (row) =>
      filter === "all" ||
      (filter === "unknown"
        ? row.date === null
        : row.date !== null &&
          Date.parse(row.date) < now - Number(filter.slice(8)) * 86400000),
  );
  if (sort)
    shown.sort((a, b) =>
      a.date === null
        ? 1
        : b.date === null
          ? -1
          : (Date.parse(a.date) - Date.parse(b.date)) *
            (sort === "asc" ? 1 : -1),
    );
  return (
    <div className="space-y-5">
      <p
        role="note"
        className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200"
      >
        {t("previewNotice")}
      </p>
      <p className="text-sm text-text-secondary">{t("meaning")}</p>
      <UserLastSeenFilters
        value={filter}
        sort={sort}
        onChange={setFilter}
        onSortChange={setSort}
      />
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-border-subtle">
            <th className="p-3">{t("previewUser")}</th>
            <th className="p-3">{t("column")}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.name} className="border-b border-border-subtle">
              <td className="p-3">{row.name}</td>
              <td className="p-3">
                <LastLoginAt value={row.date} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-text-secondary">{t("previewHelp")}</p>
    </div>
  );
}
