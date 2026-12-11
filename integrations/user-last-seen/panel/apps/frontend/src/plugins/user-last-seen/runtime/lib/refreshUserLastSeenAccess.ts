import type { User } from "@/entities/User";
import { useAuthStore } from "@/app/store/auth.store";
import { useUser } from "@/shared/store/user";
import { api } from "@/shared/api/client";
import { notifyUserLastSeenChanged } from "./userLastSeenEvents";

/** Refresh plugin-dependent grants without allowing a previous session to replace a new actor. */
export async function refreshUserLastSeenAccess() {
  const before = useAuthStore.getState();
  if (!before.user) return false;
  const { data } = await api.get<User>("/auth/me");
  const current = useAuthStore.getState();
  if (
    current.user?.id !== before.user.id ||
    current.sessionVersion !== before.sessionVersion
  )
    return false;
  current.setUser(data);
  useUser.getState().setUser(data);
  notifyUserLastSeenChanged();
  return true;
}
