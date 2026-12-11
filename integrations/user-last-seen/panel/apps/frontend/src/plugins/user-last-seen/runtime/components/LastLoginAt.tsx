import { useEffect, useState } from "react";
import { InfoTip } from "@/shared/ui/InfoTip";
import { lastLoginDate } from "../lib/lastLoginDate";
import { useUserLastSeenTranslation } from "../lib/useUserLastSeenTranslation";

export function LastLoginAt({ value }: { value?: string | null }) {
  const { t, i18n } = useUserLastSeenTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  if (value === undefined) return null;
  const date = lastLoginDate(
    value,
    i18n.resolvedLanguage ?? i18n.language ?? "en",
    now,
  );
  return (
    <span className="inline-flex items-center gap-1 text-sm">
      {date ? (
        <time
          dateTime={date.iso}
          title={date.absolute}
          className="tabular-nums"
        >
          {date.relative}
        </time>
      ) : (
        <span className="text-text-secondary">{t("unknown")}</span>
      )}
      <InfoTip label={t(date ? "exactTime" : "unknown")}>
        {date ? (
          <>
            <span className="block font-medium">{date.absolute}</span>
            <span className="mt-1 block">{t("meaning")}</span>
          </>
        ) : (
          t("unknownHelp")
        )}
      </InfoTip>
    </span>
  );
}
