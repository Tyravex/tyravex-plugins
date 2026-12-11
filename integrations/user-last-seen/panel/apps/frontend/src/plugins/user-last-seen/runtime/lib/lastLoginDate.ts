/** A successful login timestamp is independent of online presence and account activity. */
export function lastLoginDate(
  value: string | null | undefined,
  language: string,
  now = Date.now(),
) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  let locale = "en";
  try {
    locale = Intl.DateTimeFormat.supportedLocalesOf([language])[0] ?? "en";
  } catch {
    /* Invalid saved locales use the plugin's default language. */
  }
  const delta = Math.min(0, (date.getTime() - now) / 1000);
  const unit: Intl.RelativeTimeFormatUnit =
    Math.abs(delta) < 60
      ? "second"
      : Math.abs(delta) < 3600
        ? "minute"
        : Math.abs(delta) < 86400
          ? "hour"
          : Math.abs(delta) < 2592000
            ? "day"
            : Math.abs(delta) < 31536000
              ? "month"
              : "year";
  const scale = {
    second: 1,
    minute: 60,
    hour: 3600,
    day: 86400,
    month: 2592000,
    year: 31536000,
  };
  return {
    iso: date.toISOString(),
    relative: new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
      Math.trunc(delta / scale[unit as keyof typeof scale]),
      unit,
    ),
    absolute: new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZoneName: "short",
    }).format(date),
  };
}
