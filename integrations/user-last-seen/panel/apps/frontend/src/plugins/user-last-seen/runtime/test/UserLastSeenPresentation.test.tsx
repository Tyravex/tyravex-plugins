// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { USER_LAST_SEEN_NAMESPACE, USER_LAST_SEEN_PERMISSION } from "@/plugins/user-last-seen/contracts";
import { LastLoginAt } from "../components/LastLoginAt";
import { UserLastSeenPreview } from "../components/UserLastSeenPreview";
import { userLastSeenTranslations } from "@/plugins/user-last-seen/manifest";
import { groupRolePermissions } from "@/features/admin-roles/lib/groupRolePermissions";
import {
  permissionGroupLabel,
  permissionPresentation,
} from "@/features/admin-roles/lib/permissionPresentation";
import { pluginI18n } from "./fixtures";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it.each(["pl", "en", "de"])(
  "owns complete resources and a translated role permission in %s",
  async (language) => {
    const instance = await pluginI18n(language);
    const resources =
      userLastSeenTranslations[
        language as keyof typeof userLastSeenTranslations
      ];
    expect(Object.keys(resources).sort()).toEqual(
      Object.keys(userLastSeenTranslations.en).sort(),
    );
    for (const [key, text] of Object.entries(resources)) {
      expect(text.trim()).not.toBe("");
      const parameters = (value: string) =>
        [...value.matchAll(/{{([^}]+)}}/g)].map((match) => match[1]).sort();
      expect(parameters(text)).toEqual(
        parameters(
          userLastSeenTranslations.en[
            key as keyof typeof userLastSeenTranslations.en
          ],
        ),
      );
      expect(
        instance.exists(key, { ns: USER_LAST_SEEN_NAMESPACE, lng: language }),
      ).toBe(true);
    }
    const presentation = permissionPresentation(
      instance.t,
      USER_LAST_SEEN_PERMISSION,
    );
    expect(presentation.known).toBe(true);
    expect(presentation.label).toBe(resources.permission_read);
    expect(presentation.description).toBe(resources.permissionHelp);
    expect(permissionGroupLabel(instance.t, "user-last-seen")).toBe(
      resources.title,
    );
    expect(
      groupRolePermissions([
        { id: "permission", name: USER_LAST_SEEN_PERMISSION },
      ]),
    ).toEqual([
      {
        id: "user-last-seen",
        permissions: [{ id: "permission", name: USER_LAST_SEEN_PERMISSION }],
      },
    ]);
  },
);
it.each([
  ["pl", "3 dni temu"],
  ["en", "3 days ago"],
  ["de", "vor 3 Tagen"],
])(
  "shows relative and exact dates accessibly in %s",
  async (language, relative) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T12:00:00Z"));
    const instance = await pluginI18n(language);
    render(
      <I18nextProvider i18n={instance}>
        <LastLoginAt value="2026-12-01T12:00:00Z" />
      </I18nextProvider>,
    );
    const time = screen.getByText(relative);
    expect(time.getAttribute("datetime")).toBe("2026-12-01T12:00:00.000Z");
    expect(time.getAttribute("title")).toContain("2026");
    fireEvent.focus(screen.getByRole("button"));
    expect(screen.getByRole("tooltip").textContent).toContain("2026");
  },
);
it("hides an absent field and explains unknown history without claiming never", async () => {
  const instance = await pluginI18n("pl");
  const view = render(
    <I18nextProvider i18n={instance}>
      <LastLoginAt />
    </I18nextProvider>,
  );
  expect(view.container.textContent).toBe("");
  view.rerender(
    <I18nextProvider i18n={instance}>
      <LastLoginAt value={null} />
    </I18nextProvider>,
  );
  expect(screen.getByText("Brak danych")).toBeTruthy();
  fireEvent.focus(screen.getByRole("button"));
  expect(screen.getByRole("tooltip").textContent).toBe(
    userLastSeenTranslations.pl.unknownHelp,
  );
});
it("offers an explicitly marked demo with filters without account APIs", async () => {
  const instance = await pluginI18n();
  render(
    <I18nextProvider i18n={instance}>
      <UserLastSeenPreview />
    </I18nextProvider>,
  );
  expect(screen.getByRole("note").textContent).toBe(
    userLastSeenTranslations.en.previewNotice,
  );
  fireEvent.change(
    screen.getByRole("combobox", {
      name: userLastSeenTranslations.en.filterLabel,
    }),
    { target: { value: "unknown" } },
  );
  expect(screen.getByText("Taylor (demo)")).toBeTruthy();
  expect(screen.queryByText("Alex (demo)")).toBeNull();
});
