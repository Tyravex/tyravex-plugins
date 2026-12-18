import { useQuery } from "@tanstack/react-query";
import { NavigationItem } from "@/shared/ui/navigation/NavigationItem";
import { Bell } from "lucide-react";
import { useAuthStore } from "@/app/store/auth.store";
import { discordApi } from "../api/discordApi";
import { useDiscordTranslation } from "../lib/translation";
export function DiscordSidebar({
  staff,
  onNavigate,
}: {
  staff: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useDiscordTranslation(),
    actor = useAuthStore((s) => s.user),
    version = useAuthStore((s) => s.sessionVersion);
  const query = useQuery({
    queryKey: ["discord-availability", actor?.id, version],
    queryFn: ({ signal }) => discordApi.availability(signal),
    enabled: !!actor,
    retry: false,
    staleTime: 30000,
    refetchInterval: 60000,
    gcTime: 0,
  });
  if (!query.data?.available) return null;
  return (
    <NavigationItem
      to={
        staff && query.data.canManageAdmin
          ? "/admin/plugins/discord-notifications"
          : "/settings/discord-notifications"
      }
      onNavigate={onNavigate}
      label={t("title")}
      icon={Bell}
    />
  );
}
