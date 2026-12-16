# Tyravex Plugin Marketplace

Official plugin registry for the Tyravex hosting panel.

This repository provides the registry metadata and release packages used by the Tyravex Marketplace.

## German Language Pack 1.2.13 publication

The official registry points to the immutable **1.2.13** language archive, including
plugin API v1 compatibility and plugin-owned EN/PL/DE display metadata. The pack
declares no minimum panel release; translation coverage is checked separately
against its versioned English reference. Registry generation preserves these
requirements and verification compares them with the packaged manifest.

Native source packages remain separate from language/theme ZIP installation.
Earlier release archives and reference inventories remain unchanged.

## Official registry

The official registry is available at:

https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json

The registry uses schema version `1` and contains a list of published plugins.

Each plugin entry includes:

- `id` — unique plugin identifier.
- `name` — display name.
- `description` — short plugin description.
- `type` — plugin type, such as `language`.
- `version` — plugin version.
- `downloadUrl` — HTTPS URL of the release ZIP.
- `sha256` — SHA-256 checksum of the ZIP archive.
- `category` — Marketplace category.
- `source` — registry source, such as `official`.

## Available plugins

| Plugin               | Version | Type     | Language         |
| -------------------- | ------- | -------- | ---------------- |
| German Language Pack | 1.2.13   | language | German (Deutsch) |

Plugin ID: `tyravex.language.german`

## Repository structure

```text
tyravex-plugins/
├── languages/
│   └── german/
│       ├── manifest.json
│       └── locales/
├── scripts/
│   ├── build-language-plugin.ps1
│   ├── publish-registry.ps1
│   └── verify-registry.ps1
├── dist/
│   └── tyravex.language.german-1.2.13.zip
├── registry.json
└── README-marketplace.md
```

The `dist/` directory contains generated plugin packages and is not tracked by Git.

## Build a plugin package

From the repository root, run:

```powershell
.\scripts\build-language-plugin.ps1 -Language german
```

The generated archive is:

```text
dist/tyravex.language.german-1.2.13.zip
```

## Generate the registry

After building the ZIP, run:

```powershell
.\scripts\publish-registry.ps1
```

This script reads the German language plugin manifest, verifies the expected translation files, calculates the ZIP's SHA-256 checksum, and generates `registry.json`.

The generated download URL follows this format:

```text
https://github.com/Tyravex/tyravex-plugins/releases/download/<plugin-id>-v<version>/<plugin-id>-<version>.zip
```

**Important:** Generating `registry.json` does not upload the ZIP or create a GitHub Release.

## Verify the registry

Run:

```powershell
.\scripts\verify-registry.ps1
```

The verification script checks:

- Registry schema version.
- Required plugin identifiers and versions.
- Duplicate plugin IDs.
- SHA-256 checksum format.
- Presence of the local ZIP.
- SHA-256 checksum against the ZIP.
- HTTPS download URL and expected GitHub Release location.

This verifies local registry consistency. It does not confirm that GitHub Release assets are publicly accessible.

## Publish a new release

Before publishing, ensure that the plugin package and registry pass local verification.

### 1. Build and verify

```powershell
.\scripts\build-language-plugin.ps1 -Language german
.\scripts\publish-registry.ps1
.\scripts\verify-registry.ps1
```

### 2. Publish and verify the release ZIP

For German Language Pack v1.2.13, create a new release targeting the reviewed source commit and attach the verified ZIP:

```powershell
gh release create tyravex.language.german-v1.2.13 `
    ".\dist\tyravex.language.german-1.2.13.zip" `
    --repo Tyravex/tyravex-plugins `
    --title "German Language Pack v1.2.13" `
    --notes "Official German (Deutsch) language pack for Tyravex." `
    --target <reviewed-source-commit>
```

Do not recreate an existing release or replace its published archive. Download the public asset and compare its SHA-256 with the locally verified ZIP.

### 3. Publish the registry

Only after the release ZIP is publicly downloadable, commit and push the verified registry and documentation to `main`. This prevents offering an update whose download URL does not exist. Keep the existing published registry entry if release creation or asset verification fails.

### 4. Verify public URLs

Confirm that the following resources are publicly accessible:

- `registry.json` on the `main` branch.
- The ZIP asset attached to the corresponding GitHub Release.

## Tyravex Marketplace integration

In the Tyravex administration panel:

1. Navigate to **Administration → Marketplace**.
2. Find **Tyravex Official** in the repository list.
3. Select **View plugins**.
4. The panel requests the official registry through the Tyravex backend.
5. Published plugins appear with their names, descriptions, types, and versions.

The official repository is managed by Tyravex and cannot be renamed, disabled, or deleted through the community repository management interface.

## Security

Marketplace packages must be distributed over HTTPS and must include a valid SHA-256 checksum.

The registry verification scripts help ensure that metadata matches locally built archives. Release availability and actual installation behavior must be tested separately.

## Maintenance

When publishing a new plugin version:

1. Update the plugin manifest and content.
2. Build a new ZIP package.
3. Generate the registry again.
4. Verify the SHA-256 checksum.
5. Publish the registry and release asset.
6. Test the Marketplace listing and plugin installation.

Do not reuse an existing version for a modified package. Publish a new version instead.

## German 1.2.13 update

Version 1.2.13 contains all 30 modules and 4,425 keys in the expanded panel catalog, adding 1,912 German translations and refreshing 14 messages. It covers granular service permissions, membership, databases, SFTP, diagnostics, Minecraft tools, software changes, network administration and panel updates.

All 48 translation, manifest, archive and registry regression tests passed, together with 26,550 i18next runtime checks without an English fallback. The attached archive matches the reviewed sources. In the panel, select **Plugins → Check for updates**, open the German pack update preview, then confirm the update. Older panel builds may require a panel application update to expose all translated features.

## German 1.1.1 update

The 1.1.1 source includes all 27 built-in panel translation sections, adding 1,726
previously missing keys. It covers service workspaces, Minecraft and Valheim,
Eggs, artwork, themes, domains, network ports, schedules, account settings,
notifications, RBAC v2 and plugin updates. Existing German translations are
retained with terminology and encoding corrections.

Build and validate locally before updating an installed plugin with the ZIP.
Preparing a registry file does not publish a GitHub Release or its archive.
Publish the release asset before pushing registry metadata that references it.

Version 1.1.1 also translates repository update checks, verified package previews, source selection and download error states. The separately prepared 1.1.0 archive remains unchanged.

## Native integration sources

[Support Center 0.3.1](integrations/support-center/README.md) is distributed as reviewed native source in `native-plugins.json`. Its backend, UI and host adapters are compiled into a compatible Tyravex panel build. It is intentionally separate from the downloadable language/theme ZIP registry above. Do not upload the native source archive to the language/theme installer or advertise compatibility with an older panel without testing the host integration. Installation and database updates remain explicit administrator actions in the compiled native plugin card.

## Marketplace integration in 0.3.1

The compatible panel reads native-plugins.json together with the official package registry. Support Center appears once in Tyravex Official with Preview and confirmed lifecycle actions. Published, compiled and installed versions remain separate; a newer source release can require a panel update. Unknown/expired publication metadata is not presented as an unpublished plugin, and newer installed versions are never offered a downgrade. No migration definitions or live data are changed by this source release.

## Local theme drafts

[Aurora](themes/aurora/README.md) is prepared locally as a declarative theme ZIP. Its source owns EN/PL/DE names and descriptions. Preparing its archive does not add a registry entry, publish a release or install it in a panel. Publish the release asset and verify the checksum before advertising a downloadable version.
