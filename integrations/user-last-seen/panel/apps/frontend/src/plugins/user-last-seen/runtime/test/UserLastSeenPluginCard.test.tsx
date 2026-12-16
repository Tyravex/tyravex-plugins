// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { USER_LAST_SEEN_PLUGIN_ID, USER_LAST_SEEN_PERMISSION } from "@/plugins/user-last-seen/contracts";
import { useAuthStore } from "@/app/store/auth.store";
import { UserLastSeenPluginCard } from "../components/UserLastSeenPluginCard";
import {
  userLastSeenPlugin,
  userLastSeenTranslations,
} from "@/plugins/user-last-seen/manifest";
import { actor, pluginI18n } from "./fixtures";

const mock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  setUser: vi.fn(),
}));
vi.mock("@/shared/api/client", () => ({
  api: { get: mock.get, post: mock.post },
}));
vi.mock("@/shared/store/user", () => ({
  useUser: { getState: () => ({ setUser: mock.setUser }) },
}));
const labels = userLastSeenTranslations.en;
let installed: { status: string; version: string } | null;
let supported: boolean;
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  supported = true;
  installed = null;
  useAuthStore.setState({
    user: actor(["plugin:read", "plugin:manage", "plugin:delete"]),
    sessionVersion: 1,
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  mock.get.mockImplementation((url: string) =>
    Promise.resolve({
      data:
        url === "/auth/me"
          ? actor([
              "plugin:read",
              "plugin:manage",
              "plugin:delete",
              ...(installed?.status === "INSTALLED"
                ? [USER_LAST_SEEN_PERMISSION]
                : []),
            ])
          : supported
            ? [
                {
                  manifest: userLastSeenPlugin,
                  source: "BUNDLED",
                  installed,
                },
              ]
            : [],
    }),
  );
  mock.post.mockImplementation((url: string) => {
    installed = url.endsWith("/uninstall")
      ? null
      : {
          status: url.endsWith("/disable") ? "DISABLED" : "INSTALLED",
          version: "0.1.0",
        };
    return Promise.resolve({ data: {} });
  });
});
afterEach(() => {
  cleanup();
  client.clear();
  useAuthStore.setState({ user: null });
});
async function show(publication?: import("@shared/types").NativeMarketplacePlugin) {
  const instance = await pluginI18n();
  return render(
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={client}>
        <UserLastSeenPluginCard publication={publication} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
function confirm() {
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: USER_LAST_SEEN_PLUGIN_ID },
  });
  fireEvent.click(screen.getByRole("button", { name: labels.confirm }));
}
it("shows an unpublished local demo even when the host has no entry and never installs on preview", async () => {
  supported = false;
  await show();
  await screen.findByText(labels.hostRequired);
  expect(screen.queryByRole("button", { name: labels.install })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: labels.preview }));
  expect(screen.getByText(labels.previewNotice)).toBeTruthy();
  expect(screen.getByText(labels.local)).toBeTruthy();
  expect(mock.post).not.toHaveBeenCalled();
  expect(mock.get).not.toHaveBeenCalledWith("/auth/me");
});
it("requires confirmation and refreshes the owner's new permission immediately after installation", async () => {
  await show();
  expect(useAuthStore.getState().user?.permissions).not.toContain(
    USER_LAST_SEEN_PERMISSION,
  );
  fireEvent.click(await screen.findByRole("button", { name: labels.install }));
  expect(
    (screen.getByRole("button", { name: labels.confirm }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(mock.post).not.toHaveBeenCalled();
  confirm();
  await waitFor(() =>
    expect(useAuthStore.getState().user?.permissions).toContain(
      USER_LAST_SEEN_PERMISSION,
    ),
  );
  expect(mock.post).toHaveBeenCalledWith(
    `/admin/local-plugins/${USER_LAST_SEEN_PLUGIN_ID}/install`,
    { confirmation: USER_LAST_SEEN_PLUGIN_ID },
  );
  expect(mock.get).toHaveBeenCalledWith("/auth/me");
  expect(mock.setUser).toHaveBeenCalled();
  await waitFor(() =>
    expect(screen.getByText(labels.active).className).toContain("emerald"),
  );
});
it("disables the plugin and removes its grant without logging out", async () => {
  installed = { status: "INSTALLED", version: "0.1.0" };
  useAuthStore.setState({
    user: actor(["plugin:read", "plugin:manage", USER_LAST_SEEN_PERMISSION]),
  });
  await show();
  fireEvent.click(await screen.findByRole("button", { name: labels.disable }));
  await waitFor(() =>
    expect(useAuthStore.getState().user?.permissions).not.toContain(
      USER_LAST_SEEN_PERMISSION,
    ),
  );
  expect(mock.post).toHaveBeenCalledWith(
    `/admin/plugins/${USER_LAST_SEEN_PLUGIN_ID}/disable`,
  );
  await waitFor(() =>
    expect(screen.getByText(labels.disabled).className).toContain("red"),
  );
});
it("keeps plugin data by default when explicitly uninstalling an already disabled plugin", async () => {
  installed = { status: "DISABLED", version: "0.1.0" };
  await show();
  fireEvent.click(
    await screen.findByRole("button", { name: labels.uninstall }),
  );
  expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
    false,
  );
  confirm();
  await waitFor(() =>
    expect(mock.post).toHaveBeenCalledWith(
      `/admin/local-plugins/${USER_LAST_SEEN_PLUGIN_ID}/uninstall`,
      { confirmation: USER_LAST_SEEN_PLUGIN_ID, deleteData: false },
    ),
  );
});
it("does not offer installation without management access", async () => {
  useAuthStore.setState({ user: actor(["plugin:read"]) });
  await show();
  await screen.findByText(labels.notInstalled);
  expect(screen.queryByRole("button", { name: labels.install })).toBeNull();
  expect(screen.getByRole("button", { name: labels.preview })).toBeTruthy();
});
it("does not replace another session when an earlier install completes late", async () => {
  let finish!: () => void;
  mock.post.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await show();
  fireEvent.click(await screen.findByRole("button", { name: labels.install }));
  confirm();
  act(() =>
    useAuthStore.setState({ user: { ...actor(), id: 9 }, sessionVersion: 2 }),
  );
  await act(async () => finish());
  expect(mock.get).not.toHaveBeenCalledWith("/auth/me");
  expect(useAuthStore.getState().user?.id).toBe(9);
});

it("uses the catalog publication instead of claiming an official release is local and unpublished", async () => {
  await show({ id: userLastSeenPlugin.id, runtime: "native", type: "integration", name: userLastSeenPlugin.name!, repositoryUrl: "https://github.com/Tyravex/tyravex-plugins", path: "integrations/user-last-seen", languages: ["en","pl","de"], publishedVersion: userLastSeenPlugin.version, compiledVersion: userLastSeenPlugin.version });
  expect(await screen.findByText(labels.published)).toBeTruthy();
  expect(screen.queryByText(labels.local)).toBeNull();
  expect(mock.post).not.toHaveBeenCalled();
});
it("does not infer an unpublished release from a missing publication version", async () => {
  await show({ id: userLastSeenPlugin.id, runtime: "native", type: "integration", name: userLastSeenPlugin.name!, repositoryUrl: "https://github.com/Tyravex/tyravex-plugins", path: "integrations/user-last-seen", languages: ["en","pl","de"], publishedVersion: null, compiledVersion: userLastSeenPlugin.version });
  expect(await screen.findByText(labels.publicationUnknown)).toBeTruthy();
  expect(screen.queryByText(/unpublished/i)).toBeNull();
});
