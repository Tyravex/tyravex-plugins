# Aurora Theme

Aurora is a declarative Tyravex theme with deep blue surfaces, teal accents and rounded corners. Version 1.0.0 is a local draft; it has not been published to the official registry.

The manifest owns the English plugin name and description and their EN/PL/DE presentation. The palette keeps its stable name, Aurora. No display text needs to be added to panel translations.

## Build and verification

From the tyravex-plugins repository root, using Node.js 20 or newer:

```sh
node scripts/theme-plugin.cjs verify --theme aurora
node --test tests/themes/theme-plugin.test.cjs
node scripts/theme-plugin.cjs build --theme aurora
node scripts/theme-plugin.cjs verify-archive --theme aurora
```

The builder creates `dist/tyravex.theme.aurora-1.0.0.zip` and its `.sha256` file. ZIP entries sit at the archive root and use stable timestamps, UTF-8 names and LF text. Existing versioned packages are never overwritten: verify an unchanged archive, or increase the version after editing the source.

## Install locally

1. In Tyravex, open **Administration → Plugins → Install plugin** and upload the ZIP.
2. Open **Themes** in personalization settings and publish the Aurora palette for users.
3. Users can select the published palette in their appearance settings. The administrator may also set it as the panel default.

This operation was not performed when preparing the package. Disabling or uninstalling the plugin makes the panel use an available default palette for affected users.

The package contains only `manifest.json` and this README. It does not contain JavaScript, CSS, executable code, database migrations, credentials or permissions. Layout structure stays with the panel. A public Marketplace entry must be added only after the release ZIP is published and its SHA-256 verified.
