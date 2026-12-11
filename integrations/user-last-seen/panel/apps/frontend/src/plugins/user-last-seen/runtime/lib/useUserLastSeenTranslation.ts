import { useTranslation } from "react-i18next";
import { USER_LAST_SEEN_NAMESPACE } from "@/plugins/user-last-seen/contracts";

export function useUserLastSeenTranslation() {
  return useTranslation(USER_LAST_SEEN_NAMESPACE);
}
