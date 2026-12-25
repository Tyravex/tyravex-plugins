import { createElement, lazy } from "react";
import type { FrontendPluginDefinition } from "@/features/plugins/sdk/frontend-plugin";
import { adminRoute } from "@/app/router/routeFactory";
import { discordManifest, translations } from "./manifest";
import { NAMESPACE } from "./contracts/types";
const Page = lazy(() =>
  import("./pages/DiscordNotificationsPage").then((m) => ({
    default: m.DiscordNotificationsPage,
  })),
);
const Preview = lazy(() =>
  import("./runtime/components/DiscordPreview").then((m) => ({
    default: m.DiscordPreview,
  })),
);
const DiscoveryCard = lazy(() =>
  import("./runtime/components/DiscoveryCard").then((m) => ({
    default: m.DiscoveryCard,
  })),
);
export const frontendPlugin: FrontendPluginDefinition = {
  manifest: discordManifest,
  translations,
  Preview,
  DiscoveryCard,
  previewTitle: (t) => t("title", { ns: NAMESPACE }),
  previewLink: {
    href: "/admin/plugins/discord-notifications/preview",
    label: (t) => t("openPreview", { ns: NAMESPACE }),
  },
  Sidebar: lazy(() =>
    import("./runtime/components/DiscordSidebar").then((m) => ({
      default: m.DiscordSidebar,
    })),
  ),
  Details: DiscoveryCard,
  routes: () => [
    { path: "/settings/discord-notifications", element: createElement(Page) },
    adminRoute(
      "/admin/plugins/discord-notifications",
      ["discord:manage", "system:read"],
      createElement(Page, { admin: true }),
    ),
    adminRoute(
      "/admin/plugins/discord-notifications/preview",
      "plugin:read",
      createElement(Page, { preview: true }),
    ),
  ],
  roles: {
    groups: [
      {
        id: "discord-notifications",
        permissions: ["discord:manage"],
        label: (t) => t("title", { ns: NAMESPACE }),
      },
    ],
    permission: (name, t) =>
      name === "discord:manage"
        ? {
            known: true,
            label: t("admin", { ns: NAMESPACE }),
            description: t("description", { ns: NAMESPACE }),
          }
        : undefined,
  },
};
