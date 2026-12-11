import { USER_LAST_SEEN_FILTERS, type UserLastSeenFilter, type UserLastSeenSort } from "@/plugins/user-last-seen/contracts";
import { InfoTip } from "@/shared/ui/InfoTip";
import { useUserLastSeenTranslation } from "../lib/useUserLastSeenTranslation";

export function UserLastSeenFilters({
  value,
  sort,
  onChange,
  onSortChange,
  disabled = false,
}: {
  value: UserLastSeenFilter;
  sort?: UserLastSeenSort;
  onChange: (value: UserLastSeenFilter) => void;
  onSortChange: (sort?: UserLastSeenSort) => void;
  disabled?: boolean;
}) {
  const { t } = useUserLastSeenTranslation();
  const field =
    "rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-sm disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label={t("filterLabel")}
        className={field}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value as UserLastSeenFilter)}
      >
        {USER_LAST_SEEN_FILTERS.map((filter) => (
          <option key={filter} value={filter}>
            {t(`filter_${filter}`)}
          </option>
        ))}
      </select>
      <select
        aria-label={t("sortLabel")}
        className={field}
        disabled={disabled}
        value={sort ?? ""}
        onChange={(event) =>
          onSortChange(
            event.target.value
              ? (event.target.value as UserLastSeenSort)
              : undefined,
          )
        }
      >
        <option value="">{t("sort_default")}</option>
        <option value="desc">{t("sort_desc")}</option>
        <option value="asc">{t("sort_asc")}</option>
      </select>
      <InfoTip label={t("filterLabel")}>{t("filterHelp")}</InfoTip>
    </div>
  );
}
