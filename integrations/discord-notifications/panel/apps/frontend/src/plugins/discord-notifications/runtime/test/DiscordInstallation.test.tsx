// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { DiscoveryCard } from "../components/DiscoveryCard";
import { PLUGIN_ID } from "../../contracts/types";
import en from "../../locales/en.json";
const api = vi.hoisted(() => ({
  catalog: vi.fn(),
  install: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/features/plugins/native/nativePlugins", () => ({
  nativePluginsApi: api,
}));
vi.mock("@/features/plugins/native/refreshNativePluginAccess", () => ({
  refreshNativePluginAccess: api.refresh,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => (en as Record<string, string>)[key] ?? key,
    i18n: { language: "en" },
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({
    user: { id: 42, permissions: ["plugin:read", "plugin:manage"] } as never,
    sessionVersion: 1,
  });
  api.catalog.mockResolvedValue([
    { manifest: { id: PLUGIN_ID }, installed: null },
  ]);
  api.install.mockResolvedValue({ installed: true });
});
afterEach(cleanup);
function open() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <MemoryRouter>
        <DiscoveryCard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
it("offers a preview before installation and requires the exact plugin ID before creating its schema", async () => {
  open();
  expect(
    screen.getByRole("link", { name: en.openPreview }).getAttribute("href"),
  ).toBe("/admin/plugins/discord-notifications/preview");
  fireEvent.click(await screen.findByRole("button", { name: en.install }));
  const dialog = screen.getByRole("dialog"),
    submit = within(dialog).getByRole<HTMLButtonElement>("button", {
      name: en.install,
    });
  expect(submit.disabled).toBe(true);
  fireEvent.change(within(dialog).getByLabelText(en.confirmInstall), {
    target: { value: "wrong" },
  });
  expect(submit.disabled).toBe(true);
  expect(api.install).not.toHaveBeenCalled();
  fireEvent.change(within(dialog).getByLabelText(en.confirmInstall), {
    target: { value: PLUGIN_ID },
  });
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.install).toHaveBeenCalledWith(PLUGIN_ID, PLUGIN_ID),
  );
  await waitFor(() => expect(api.refresh).toHaveBeenCalledWith(PLUGIN_ID));
});
it("does not expose installation to an administrator with read permission only", async () => {
  useAuthStore.setState({
    user: { id: 42, permissions: ["plugin:read"] } as never,
  });
  open();
  await waitFor(() => expect(api.catalog).toHaveBeenCalled());
  expect(screen.queryByRole("button", { name: en.install })).toBeNull();
});
