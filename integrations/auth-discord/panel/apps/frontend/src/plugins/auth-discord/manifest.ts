import { parseNativePluginManifest } from "@shared/types";
import manifest from "./plugin.manifest.json";
import en from "./locales/en.json";
import pl from "./locales/pl.json";
import de from "./locales/de.json";
export const providerManifest = parseNativePluginManifest(manifest);
export const translations = { en, pl, de };
