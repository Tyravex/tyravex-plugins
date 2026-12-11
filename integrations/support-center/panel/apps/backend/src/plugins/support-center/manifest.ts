/** Only host-reviewed native plugins may execute migrations or register capabilities. */
import { parseNativePluginManifest } from '@shared/types';
import manifest from './plugin.manifest.json';
export const supportCenterManifest = parseNativePluginManifest(manifest);
