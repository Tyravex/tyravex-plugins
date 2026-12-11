import { notifyPluginsChanged } from "@/features/plugins/sdk/registry";
export const USER_LAST_SEEN_CHANGED_EVENT = "tyravex:user-last-seen-changed";

export function notifyUserLastSeenChanged() {
  window.dispatchEvent(new Event(USER_LAST_SEEN_CHANGED_EVENT));
  notifyPluginsChanged();
}
