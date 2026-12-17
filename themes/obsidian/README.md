# Obsidian Theme

Neutral charcoal surfaces, violet accents and compact rounded corners. Version 1.0.0 is a local, unpublished plugin draft.

The manifest owns the English fallback and EN/PL/DE plugin name and description. The palette uses the stable name **Obsidian**. This package contains only declarative color and corner tokens; it does not add executable code, CSS, permissions, credentials or migrations.

## Build and verification

Run from the tyravex-plugins root with Node.js 20 or newer:

```sh
node scripts/theme-plugin.cjs verify --theme obsidian
node --test tests/themes/*.test.cjs
node scripts/theme-plugin.cjs build --theme obsidian
node scripts/theme-plugin.cjs verify-archive --theme obsidian
```

The ZIP and SHA-256 file are generated under `dist/tyravex.theme.obsidian-1.0.0.zip`. Existing versioned archives are never overwritten: verify an unchanged archive, or increase the version after editing its source.

## Install and make available

1. Open **Administration > Plugins > Install plugin** and upload the verified ZIP.
2. In administrator personalization settings, open **Themes** and enable the Obsidian palette for users. You may also choose it as the panel default.
3. Users can select an enabled palette in their account appearance settings. User preferences do not change administrator availability.

Preparing the package does not install it or change the current panel theme. Disabling or uninstalling its plugin makes affected users fall back to an available default. The palette keeps the panel layout and service artwork.

## Publishing

Publish the immutable ZIP and checksum before adding an official Marketplace record. Verify the downloadable bytes and manifest against the registry entry. A local build is not a public release; this draft deliberately has no public registry entry.
