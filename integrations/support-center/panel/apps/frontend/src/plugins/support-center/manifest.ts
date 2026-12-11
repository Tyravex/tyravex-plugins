import { parseNativePluginManifest } from "@shared/types";
import manifest from "./plugin.manifest.json";
export const supportCenterPlugin = parseNativePluginManifest(manifest);
import en from "./locales/en.json";
import pl from "./locales/pl.json";
import de from "./locales/de.json";

export const supportCenterTranslations = { en, pl, de };
