import { parseNativePluginManifest } from '@shared/types';
import manifest from './plugin.manifest.json';
export const providerManifest = parseNativePluginManifest(manifest);
