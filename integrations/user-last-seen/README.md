# Last login 0.2.0

Local reviewed native source draft for `tyravex.user-last-seen`. This preparation does not publish, install, enable, or run database migrations. Plugin API 1 is required; the reviewed minimum panel version is 0.0.0, including compatible development builds. Previous installed versions: 0.2.0, 0.1.1, 0.1.0.

## Source ownership

This repository authors the executable plugin sources. `panel/` contains only the backend and frontend `src/plugins/user-last-seen` roots: business logic, complete business contracts, optional SDK entries, migrations, UI, translations, and plugin tests. Shared core owns only generic SDK contracts and adapters. `manifest.json` is canonical and matches both plugin-owned manifests; localized EN/PL/DE metadata lives with the plugin.

The panel's `plugins/native-source.lock.json` is a reviewed content lock. Ordinary panel builds verify the vendored snapshot and generated composition without network access or writes. Catalog data never selects executable imports or SQL. Explicit review and guarded synchronization are separate steps.

## Review and synchronize from a panel checkout

```powershell
node scripts/plugins/composition.cjs review --source ../tyravex-plugins
# Review the lock diff before applying the source snapshot.
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins
node scripts/plugins/composition.cjs sync --source ../tyravex-plugins --apply
node scripts/plugins/composition.cjs generate
pnpm build
pnpm test:pluginless
```

Review verifies repository inventory hashes and canonical manifests without executing repository code. Sync permits missing files or bytes matching the prior reviewed inventory/receipt; local edits reject the complete plan. Retired inventory files are removed only after hash checks and full local backups. No Git writes, database operations, application restarts, or publication occur. The panel's `capture` command exists only for the initial source migration; future changes begin here in the plugin repository.

## Verify and archive from this repository

```powershell
node scripts/native-plugin.cjs verify --plugin user-last-seen
node scripts/native-plugin.cjs compare --plugin user-last-seen --panel ../panel
node --test tests/native/*.test.cjs
./scripts/build-native-plugin.ps1 -Plugin user-last-seen
./scripts/build-native-plugin.ps1 -Plugin user-last-seen -VerifyOnly
./scripts/verify-historical-archives.ps1
```

The source ZIP has a new version and cannot overwrite any existing archive or checksum. Historical archives, German references, and the published registry remain immutable. Native source archives are separate from language/theme Marketplace ZIP installation. See [implementation details](docs/implementation.md) for plugin business behavior.

Version 0.2.1 corrects publication labels using the official catalog, preserves the existing card layout, and distinguishes missing publication data from an unpublished plugin. The version belongs to the plugin manifest; applying native code still requires a host build containing it.
