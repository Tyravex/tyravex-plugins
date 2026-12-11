import { PluginBoundary } from "@/features/plugins/sdk/PluginBoundary";
import type { RouteObject } from "react-router-dom";
import { adminRoute } from "@/app/router/routeFactory";
import { lazy } from "react";
const SupportCenterPage = lazy(() => import("@/plugins/support-center/pages/SupportCenterPage").then(m => ({ default: m.SupportCenterPage })));
const SupportTicketPage = lazy(() => import("@/plugins/support-center/pages/SupportTicketPage").then(m => ({ default: m.SupportTicketPage })));
export function supportRoutes(): RouteObject[] {
  return [
    { path: "/support", element: <PluginBoundary><SupportCenterPage /></PluginBoundary> },
    { path: "/support/tickets/:ticketId", element: <PluginBoundary><SupportTicketPage /></PluginBoundary> },
    adminRoute("/admin/support", "support:read", <PluginBoundary><SupportCenterPage staff/></PluginBoundary>),
    adminRoute("/admin/support/tickets/:ticketId", "support:read", <PluginBoundary><SupportTicketPage staff/></PluginBoundary>),
    adminRoute("/admin/plugins/local/support-center/preview", "plugin:read", <PluginBoundary><SupportCenterPage preview/></PluginBoundary>),
  ];
}

