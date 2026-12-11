import { useEffect } from "react";
import { PLUGINS_CHANGED_EVENT } from "@/features/plugins/sdk/registry";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/app/store/auth.store";
import { supportCenterApi } from "../api/supportCenterApi";

export function useSupportAvailability(enabled = true) {
  const client = useQueryClient();
  useEffect(() => {
    const refresh = () => {void client.invalidateQueries({queryKey:["support-availability"]});};
    window.addEventListener(PLUGINS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(PLUGINS_CHANGED_EVENT, refresh);
  },[client]);
  const actorId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ["support-availability", actorId],
    queryFn: supportCenterApi.availability,
    enabled: enabled && !!actorId,
    staleTime: 60000,
    retry: false,
  });
}
