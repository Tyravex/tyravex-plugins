import type { BackendPluginEntry } from "@/modules/plugins/sdk/backend-plugin";
import { discordDefinition } from "./definition";
export const backendPlugin: BackendPluginEntry = {
  definition: discordDefinition,
};
