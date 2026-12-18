import { Headset } from "lucide-react";
import { NavigationItem } from "@/shared/ui/navigation/NavigationItem";
import { useAuthStore } from "@/app/store/auth.store";
import { useSupportAvailability } from "../hooks/useSupportAvailability";
import { useSupportTranslation } from "../lib/useSupportTranslation";
import { useSupportUnreadCount } from "../hooks/useSupportUnreadCount";

export function SupportNavigationLink({
  staff,
  onNavigate,
}: {
  staff: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useSupportTranslation();
  const canRead = useAuthStore(
    (state) => !!state.user?.permissions.includes("support:read"),
  );
  const availability = useSupportAvailability();
  const unread = useSupportUnreadCount(
    staff,
    !!availability.data?.enabled && availability.data.ready !== false,
  );
  if (!availability.data?.enabled || (staff && !canRead)) return null;
  return (
    <NavigationItem
      to={staff ? "/admin/support" : "/support"}
      onNavigate={onNavigate}
      label={t(staff ? "staffTitle" : "title")}
      icon={Headset}
      badge={
        !!unread.data?.tickets && (
          <span
            aria-label={t("unreadTickets", { count: unread.data.tickets })}
            className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[10px] text-white"
          >
            {unread.data.tickets > 99 ? "99+" : unread.data.tickets}
          </span>
        )
      }
    />
  );
}
