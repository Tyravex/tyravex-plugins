import { useQuery } from "@tanstack/react-query";
import { NavLink } from "react-router-dom";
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
    <NavLink
      to={
        staff && query.data.canManageAdmin
          ? "/admin/plugins/discord-notifications"
          : "/settings/discord-notifications"
      }
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] ${isActive ? "bg-primary/15 text-primary" : "text-text-secondary hover:bg-primary/5"}`
      }
    >
      <Bell size={16} />
      <span>{t("title")}</span>
    </NavLink>
  );
}
