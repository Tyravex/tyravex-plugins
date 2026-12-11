// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AdminUserDetailsPage } from "@/pages/admin/users/AdminUserDetailsPage";
import { useAuthStore } from "@/app/store/auth.store";
import { actor, account, pluginI18n } from "./fixtures";
import { userLastSeenTranslations } from "@/plugins/user-last-seen/manifest";
const mock = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/features/admin-users/api/admin-users.api", () => ({
  getAdminUser: mock.get,
}));
vi.mock("@/features/admin-users/components/AdminUserServices", () => ({
  AdminUserServices: () => null,
}));
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: actor() });
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});
async function show() {
  const instance = await pluginI18n();
  return render(
    <I18nextProvider i18n={instance}>
      <MemoryRouter initialEntries={["/admin/users/42"]}>
        <Routes>
          <Route path="/admin/users/:id" element={<AdminUserDetailsPage />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}
it("keeps the plugin field hidden when the backend omits the property", async () => {
  mock.get.mockResolvedValue(account());
  await show();
  await screen.findByRole("heading", { name: "example", level: 1 });
  expect(screen.queryByText(userLastSeenTranslations.en.column)).toBeNull();
});
it("shows no data rather than never for a null recorded date", async () => {
  mock.get.mockResolvedValue(account(null));
  await show();
  expect(
    await screen.findByText(userLastSeenTranslations.en.unknown),
  ).toBeTruthy();
  expect(screen.getByText(userLastSeenTranslations.en.meaning)).toBeTruthy();
});
it("requires the dedicated permission even if a stale response still has a date", async () => {
  useAuthStore.setState({ user: actor(["user:read"]) });
  mock.get.mockResolvedValue(account("2026-12-01T12:00:00Z"));
  await show();
  await screen.findByRole("heading", { name: "example", level: 1 });
  expect(screen.queryByText(userLastSeenTranslations.en.column)).toBeNull();
  expect(document.querySelector("time")).toBeNull();
});
it("removes a visible date as soon as its plugin permission is revoked", async () => {
  mock.get.mockResolvedValue(account("2026-12-01T12:00:00Z"));
  await show();
  await waitFor(() => expect(document.querySelector("time")).not.toBeNull());
  act(() => useAuthStore.setState({ user: actor(["user:read"]) }));
  expect(document.querySelector("time")).toBeNull();
});
