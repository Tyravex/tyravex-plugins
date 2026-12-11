// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAdminUsers } from "@/features/admin-users/hooks/useAdminUsers";
import { useAuthStore } from "@/app/store/auth.store";
import { notifyUserLastSeenChanged } from "../lib/userLastSeenEvents";
import { actor, users } from "./fixtures";
const mock = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/features/admin-users/api/admin-users.api", () => ({
  getAdminUsers: mock.get,
  updateAdminUserStatus: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
beforeEach(() => {
  vi.resetAllMocks();
  useAuthStore.setState({ user: actor(), sessionVersion: 1 });
  mock.get.mockResolvedValue(users());
});
afterEach(() => {
  cleanup();
  useAuthStore.setState({ user: null });
});
it("sends filter and sort to the server and resets pagination for each change", async () => {
  const { result } = renderHook(useAdminUsers);
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.setPage(3));
  await waitFor(() => expect(result.current.data).not.toBeNull());
  act(() => result.current.extensions[0].onChange({lastSeen:"inactive30"}));
  await waitFor(() =>
    expect(mock.get).toHaveBeenLastCalledWith(
      1,
      "",
      "all",
      expect.any(AbortSignal),
      { lastSeen: "inactive30" },
    ),
  );
  await waitFor(() => expect(result.current.data).not.toBeNull());
  act(() => result.current.setPage(4));
  await waitFor(() => expect(result.current.data).not.toBeNull());
  act(() => result.current.extensions[0].onChange({...result.current.extensions[0].state,lastSeenSort:"asc"}));
  await waitFor(() =>
    expect(mock.get).toHaveBeenLastCalledWith(
      1,
      "",
      "all",
      expect.any(AbortSignal),
      { lastSeen: "inactive30", lastSeenSort: "asc" },
    ),
  );
});
it.each([
  "USER_LAST_SEEN_UNAVAILABLE",
  "USER_LAST_SEEN_READ_REQUIRED",
  "USER_LAST_SEEN_PERMISSION_REQUIRED",
])(
  "drops filters and stale dates after %s then requests the baseline list",
  async (code) => {
    const { result } = renderHook(useAdminUsers);
    await waitFor(() =>
      expect(result.current.extensions[0]?.enabled).toBe(true),
    );
    mock.get
      .mockRejectedValueOnce({
        response: { status: 403, data: { message: code } },
      })
      .mockResolvedValue(users(false));
    act(() => result.current.extensions[0].onChange({lastSeen:"inactive7"}));
    await waitFor(() =>
      expect((result.current.data?.items[0] as {lastLoginAt?:string|null}|undefined)?.lastLoginAt).toBeUndefined(),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.extensions[0]?.state.lastSeen).toBeUndefined();
    expect(result.current.extensions[0]?.state.lastSeenSort).toBeUndefined();
    expect(result.current.extensions[0]?.enabled).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mock.get).toHaveBeenCalledTimes(3);
    expect(mock.get).toHaveBeenLastCalledWith(
      1,
      "",
      "all",
      expect.any(AbortSignal),
      {},
    );
  },
);
it("never sends plugin filters without the dedicated read permission", async () => {
  useAuthStore.setState({ user: actor(["user:read"]) });
  const { result } = renderHook(useAdminUsers);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.extensions).toEqual([]);
  expect(result.current.extensions[0]?.state.lastSeen).toBeUndefined();
  expect(mock.get).toHaveBeenLastCalledWith(
    1,
    "",
    "all",
    expect.any(AbortSignal),
    {},
  );
});
it("refreshes the baseline list on a local plugin lifecycle event", async () => {
  const { result } = renderHook(useAdminUsers);
  await waitFor(() =>
    expect(result.current.extensions[0]?.enabled).toBe(true),
  );
  mock.get.mockResolvedValue(users(false));
  act(notifyUserLastSeenChanged);
  await waitFor(() =>
    expect(result.current.extensions[0]?.enabled).toBe(false),
  );
  expect(mock.get).toHaveBeenCalledTimes(2);
});
