import { expect, it } from "vitest";
import { lastLoginDate } from "../lib/lastLoginDate";
const now = Date.parse("2026-12-04T12:00:00Z");
it.each([
  ["pl", "3 dni temu"],
  ["en", "3 days ago"],
  ["de", "vor 3 Tagen"],
])("formats a successful login using %s", (locale, expected) => {
  const value = lastLoginDate("2026-12-01T12:00:00Z", locale, now);
  expect(value?.relative).toBe(expected);
  expect(value?.iso).toBe("2026-12-01T12:00:00.000Z");
  expect(value?.absolute).toContain("2026");
});
it.each([null, undefined, "", "bad date"])(
  "does not invent a date for %s",
  (value) => expect(lastLoginDate(value, "en", now)).toBeNull(),
);
it("keeps a valid fallback for an invalid saved locale and clock skew", () => {
  const result = lastLoginDate("2026-12-04T12:01:00Z", "invalid_locale", now);
  expect(result?.relative).toBe("now");
  expect(result?.absolute).toContain("2026");
});
