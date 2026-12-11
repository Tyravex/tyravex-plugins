// @vitest-environment jsdom
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { AdminUsersTable } from "@/features/admin-users/components/AdminUsersTable";
import { pluginI18n, users, account } from "./fixtures";
import { frontendPlugin } from "../../entry";
import { Filters, Heading, Cell } from "../../extensions";
import { userLastSeenTranslations } from "@/plugins/user-last-seen/manifest";
afterEach(cleanup);
const props = (): ComponentProps<typeof AdminUsersTable> => ({
  search: "",
  setSearch: vi.fn(),
  status: "all",
  onStatusFilter: vi.fn(),
  onSearch: vi.fn(),
  page: 1,
  setPage: vi.fn(),
  data: users(),
  loading: false,
  error: null,
  busy: false,
  canManage: false,
  extensions: [{definition:{...frontendPlugin.userList!,Filters,Heading,Cell},state:{},enabled:true,onChange:vi.fn()}],
  onView: vi.fn(),
  onSelectRoles: vi.fn(),
  onEdit: vi.fn(),
  onChangeStatus: vi.fn(),
});
it.each([
  [false, true],
  [true, false],
])(
  "hides dates unless both response availability=%s and read grant=%s are present",
  async (enabled, grant) => {
    const instance = await pluginI18n();
    const value = props();
    render(
      <I18nextProvider i18n={instance}>
        <AdminUsersTable
          {...value}
          extensions={grant ? value.extensions : []}
          data={users(enabled)}
        />
      </I18nextProvider>,
    );
    expect(screen.queryByText(userLastSeenTranslations.en.column)).toBeNull();
    expect(
      screen.queryByLabelText(userLastSeenTranslations.en.filterLabel),
    ).toBeNull();
    expect(document.querySelector("time")).toBeNull();
  },
);
it("keeps server ordering and delegates filters and sorting to the parent request", async () => {
  const instance = await pluginI18n();
  const value = props();
  const older = {
    ...account("2026-01-01T00:00:00Z"),
    username: "Older",
    id: 2,
  };
  const newer = {
    ...account("2026-12-01T00:00:00Z"),
    username: "Newer",
    id: 3,
  };
  render(
    <I18nextProvider i18n={instance}>
      <AdminUsersTable
        {...value}
        extensions={value.extensions!.map(extension=>({...extension,state:{lastSeenSort:"desc"}}))}
        data={{ ...users(), items: [older, newer] }}
      />
    </I18nextProvider>,
  );
  const names = screen
    .getAllByRole("button")
    .map((button) => button.textContent)
    .filter((text) => ["Older", "Newer"].includes(text ?? ""));
  expect(names).toEqual(["Older", "Newer"]);
  fireEvent.change(
    screen.getByRole("combobox", {
      name: userLastSeenTranslations.en.filterLabel,
    }),
    { target: { value: "unknown" } },
  );
  fireEvent.change(
    screen.getByRole("combobox", {
      name: userLastSeenTranslations.en.sortLabel,
    }),
    { target: { value: "asc" } },
  );
  expect(value.extensions![0].onChange).toHaveBeenCalledWith({lastSeen:"unknown",lastSeenSort:"desc"});
  expect(value.extensions![0].onChange).toHaveBeenCalledWith({lastSeenSort:"asc"});
});
it("removes previously visible dates immediately when the flag is removed", async () => {
  const instance = await pluginI18n();
  const value = props();
  const view = render(
    <I18nextProvider i18n={instance}>
      <AdminUsersTable {...value} />
    </I18nextProvider>,
  );
  expect(document.querySelector("time")).not.toBeNull();
  view.rerender(
    <I18nextProvider i18n={instance}>
      <AdminUsersTable {...value} data={users(false)} />
    </I18nextProvider>,
  );
  expect(document.querySelector("time")).toBeNull();
  expect(screen.queryByText(userLastSeenTranslations.en.column)).toBeNull();
});
