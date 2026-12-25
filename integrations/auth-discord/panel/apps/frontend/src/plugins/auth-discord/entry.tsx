import type { FrontendPluginDefinition } from "@/features/plugins/sdk/frontend-plugin";
import { providerManifest, translations } from "./manifest";
import { Details } from "./runtime/components/AuthProviderDetails";
export const frontendPlugin: FrontendPluginDefinition = {
  manifest: providerManifest,
  translations,
  Details,
};
