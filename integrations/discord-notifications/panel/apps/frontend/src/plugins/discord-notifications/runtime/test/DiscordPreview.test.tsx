// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { DiscordNotificationsPage } from "../../pages/DiscordNotificationsPage";
import en from "../../locales/en.json";
const api = vi.hoisted(() => ({
  state: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  test: vi.fn(),
}));
vi.mock("../api/discordApi", () => ({ discordApi: api }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      (en as Record<string, string>)[key] ?? options?.defaultValue ?? key,
    i18n: { language: "en" },
  }),
}));
vi.mock("@/shared/lib/unsaved-changes/useUnsavedChanges", () => ({
  useUnsavedChanges: () => ({
    requestAction: (action: () => void) => action(),
    markSaved: () => {},
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.setState({ user: { id: 42 } as never, sessionVersion: 1 });
});
afterEach(cleanup);
function open(preview = true) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <MemoryRouter>
        <DiscordNotificationsPage preview={preview} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const button = (name: string) =>
  screen.getByRole("button", { name, exact: true });
it("provides interactive templates and simulated success/failure history without any API request", async () => {
  open();
  fireEvent.click(button(en.templates));
  fireEvent.change(screen.getByLabelText(/Card title/), {
    target: { value: "My **{{service.name}}**" },
  });
  expect(
    screen.getByRole("heading", { name: "My Minecraft Demo" }),
  ).toBeTruthy();
  fireEvent.click(button(en.simulateEvent));
  fireEvent.click(button(en.simulateFailure));
  fireEvent.click(button(en.history));
  expect(
    screen.getByText(en.status_DELIVERED, { selector: "span" }),
  ).toBeTruthy();
  expect(screen.getByText(en.status_FAILED, { selector: "span" })).toBeTruthy();
  for (const method of Object.values(api))
    expect(method).not.toHaveBeenCalled();
});
it("keeps test delivery explicit and can restore localized defaults after confirmation", async () => {
  open();
  fireEvent.click(button(en.templates));
  fireEvent.change(screen.getByLabelText(/Card title/), {
    target: { value: "Changed title" },
  });
  fireEvent.click(button(en.defaults));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: en.confirm }));
  expect((screen.getByLabelText(/Card title/) as HTMLInputElement).value).toBe(
    "{{service.name}} — {{event.name}}",
  );
  fireEvent.click(button(en.test));
  expect(screen.getByRole("dialog")).toBeTruthy();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: en.confirm,
    }),
  );
  fireEvent.click(button(en.history));
  expect(
    screen.getByText(en.status_DELIVERED, { selector: "span" }),
  ).toBeTruthy();
  expect(api.test).not.toHaveBeenCalled();
});
it("distinguishes personal services from administrative system alerts", () => {
  open();
  fireEvent.click(button(en.events));
  expect(screen.queryByLabelText(en["event_system.alert"])).toBeNull();
  fireEvent.change(screen.getByLabelText(en.previewScope), {
    target: { value: "admin" },
  });
  fireEvent.click(button(en.events));
  expect(screen.getByLabelText(en["event_system.alert"])).toBeTruthy();
});
it("shows installation availability instead of editable controls in live mode when inactive", async () => {
  api.state.mockResolvedValue({
    available: false,
    canManageAdmin: false,
    connections: [],
    services: [],
    history: [],
    hasMore: false,
  });
  open(false);
  await waitFor(() => expect(screen.getByText(en.notInstalled)).toBeTruthy());
  expect(screen.queryByRole("button", { name: en.save })).toBeNull();
  expect(api.state).toHaveBeenCalled();
});
