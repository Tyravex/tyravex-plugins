# Tyravex Plugins

Official plugins and language packs for **Tyravex**.

This repository contains official plugin sources, language packs, build and verification scripts, automated tests, and the public registry used by the Tyravex Marketplace.

## Current source and published packages

German Language Pack **1.2.55** adds native Left 4 Dead 2 game modes, reviewed campaign starts and Steam platform validation guidance. It adds Luanti / Minetest Game allocation, preserved worlds, source provenance and log-only console guidance. The exact English reference is stored in `tests/references/german/1.2.93/en`. Preparing sources or a ZIP does not publish an update.


Luanti guidance identifies the headless build provider and the separately pinned official game sources. It explains allocated UDP, persistent world/configuration data and the log-only console; this pack does not enable ncurses input or update a running service.

The public registry serves German **1.2.93**. Earlier immutable archives and reference inventories are retained. Every published update retains its matching release asset and checksum.

Reviewed native source packages are listed in native-plugins.json: [Support Center](integrations/support-center/README.md) **0.4.0**, [User Last Seen](integrations/user-last-seen/README.md) **0.2.1**, and [Discord Notifications](integrations/discord-notifications/README.md) **0.1.0**. Published source metadata, a panel's compiled capabilities and installed database state are distinct. Native packages require a compatible reviewed panel build; the language/theme ZIP installer cannot load arbitrary backend code.

Aurora, Obsidian, Emerald and Ocean are local theme-plugin drafts; see [theme sources and previews](themes/README.md). Their ZIPs are not published Marketplace entries.

## Repository structure

```text
tyravex-plugins/
├── .github/
│   └── workflows/
│       ├── ci.yml                      # Implemented locally
│       ├── prepare-release.yml         # Planned
│       └── publish-release.yml         # Planned
├── languages/
│   └── german/
│       ├── manifest.json
│       └── locales/                    # 33 JSON translation files
├── scripts/
│   ├── build-language-plugin.ps1
│   ├── publish-registry.ps1
│   ├── verify-registry.ps1
│   └── set-plugin-version.ps1          # Planned
├── tests/
│   ├── Test-TranslationValidation.ps1
│   ├── Test-Translations.ps1
│   ├── Test-Manifest.ps1
│   ├── Test-Archive.ps1
│   └── Test-Registry.ps1
├── dist/                                # Generated; ignored by Git
├── registry.json
├── README.md
├── README-marketplace.md
├── .gitattributes
├── .gitignore
└── LICENSE
```

**Development status:** The five test suites and the GitHub Actions CI workflow have been implemented and passed local checks. Current source changes still require exact-commit CI; historical runs do not validate later local edits. Automated version preparation and release publication remain planned.

## Requirements

- Windows PowerShell 5.1 or PowerShell 7+ for the existing build scripts.
- PowerShell 7 for the GitHub Actions CI environment.
- A valid plugin manifest and all declared translation files.
- Git for repository management.
- A local checkout of the public [Tyravex panel repository](https://github.com/Tyravex/panel) to validate translations against the English source files.
- GitHub CLI (`gh`) for manual release publication, when using the CLI-based publishing workflow.

PowerShell 7 is recommended for local development and CI consistency.

## Building a language plugin

Run from the repository root:

```powershell
.\scripts\build-language-plugin.ps1 -Language german
```

The build script validates the manifest, checks translation file paths and JSON syntax, creates the ZIP package, and verifies its entry list.

Generated archive:

```text
dist/tyravex.language.german-1.2.13.zip
```

The `dist/` directory contains generated artifacts and is ignored by Git.

## Language plugin structure

Language plugins are stored under `languages/<language>/`.

The generated ZIP contains the manifest and translations at its root:

```text
manifest.json
locales/
  adminAudit.json
  adminNodes.json
  ...
  sidebar.json
```

German Language Pack 1.2.13 contains 30 translation JSON files; the previous 1.1.1 release contains 27. Its manifest declares the plugin ID, type, version, language metadata, and the list of included translation files.

## Tyravex Marketplace

The public official registry is available at:

[Official registry (raw JSON)](https://raw.githubusercontent.com/Tyravex/tyravex-plugins/main/registry.json)

It uses `schemaVersion: 1` and lists plugin metadata, download URLs, and SHA-256 checksums.

See [Marketplace documentation](README-marketplace.md) for the registry format and publishing process.

## Generating and verifying the registry

First build the plugin:

```powershell
.\scripts\build-language-plugin.ps1 -Language german
```

Generate the local registry:

```powershell
.\scripts\publish-registry.ps1
```

Verify it against the generated ZIP:

```powershell
.\scripts\verify-registry.ps1
```

The registry verifier checks required metadata, uniqueness of plugin identifiers, manifest consistency, the expected official HTTPS GitHub Release download URL, and whether the local ZIP matches the declared SHA-256 checksum.

**Important:** Running `publish-registry.ps1` writes the local `registry.json`. Building a new ZIP may produce a different SHA-256 checksum even if the plugin version is unchanged. Do not replace registry metadata for an already published release unless it matches the actual immutable release asset.

Local verification does not confirm that the corresponding GitHub Release asset is publicly available.

## Installing a plugin

The German Language Pack can currently be installed manually:

1. Open the Tyravex administration panel.
2. Navigate to **Administration → Plugins**.
3. Select the downloaded plugin ZIP archive.
4. Install the plugin.
5. Enable it if required.
6. Select **Deutsch** in the language switcher.

Direct installation through Marketplace is planned.

## Development

When modifying a language plugin:

1. Edit its JSON translations in `languages/<language>/locales/`.
2. Update the manifest if the declared file list changes.
3. Build the plugin.
4. Run all automated tests.
5. Test the package in Tyravex.
6. Prepare a new version before publishing changed artifacts.

Do not overwrite previously published plugin releases.

## Testing and CI

Four automated test scripts are available in `tests/`:

| Script                  | What it checks                                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Test-Translations.ps1` | Translation JSON, keys, values, and placeholders against the panel's English locale files                       |
| `Test-Manifest.ps1`     | Manifest validation and rejection of malformed plugin definitions                                               |
| `Test-Archive.ps1`      | ZIP structure, expected entries, file integrity, and rejection of malformed archives                            |
| `Test-Registry.ps1`     | Registry schema, required metadata, unique IDs, HTTPS release URLs, manifest consistency, and local ZIP SHA-256 |

### Run tests locally

Check out both repositories in the same parent directory, or supply the correct path to your existing panel checkout. For example:

```text
Tyravex/
├── panel/
└── tyravex-plugins/
```

From the root of `tyravex-plugins`, run:

```powershell
.\tests\Test-Translations.ps1 -PanelRoot "..\panel"
.\tests\Test-Manifest.ps1
.\tests\Test-Archive.ps1
.\tests\Test-Registry.ps1
```

The manifest, archive, and registry test suites work with temporary copies of plugin files. They do not publish releases or modify the official registry.

### GitHub Actions CI

The workflow at `.github/workflows/ci.yml` is configured to run on:

- Pushes to `main`.
- Pull requests targeting `main`.
- Manual invocation (`workflow_dispatch`).

CI uses a Windows runner with PowerShell 7. It checks out the public `Tyravex/panel` repository to compare German translations with the English source files, then runs all four test suites.

The workflow has read-only repository permissions and does not create releases, publish packages, update the registry, or push commits.

**CI status:** All four test suites have passed locally: 19 translation files checked, plus 7 manifest tests, 5 archive tests, and 18 registry tests (30 test scenarios total). These results do not yet establish that the workflow has passed on GitHub Actions.

## Versioning and releases

Plugins use Semantic Versioning (`MAJOR.MINOR.PATCH`):

- **PATCH:** backward-compatible corrections.
- **MINOR:** backward-compatible additions.
- **MAJOR:** incompatible changes.

Versions and GitHub Releases are currently managed manually.

Planned automation will support controlled version preparation, test verification, GitHub Release publication, and registry updates.

Passing CI tests alone will not trigger a release.

## Release automation (planned)

The proposed publishing process will:

1. Select a plugin and version increment.
2. Prepare a version-change Pull Request.
3. Validate the manifest, translations, archive, and registry.
4. Require review before publishing.
5. Publish a new immutable GitHub Release.
6. Verify the release asset and update the official registry.

The workflow must reject duplicate release tags, invalid assets, and checksum mismatches.

## Security and integrity

- Plugin download URLs must use HTTPS and match the expected official GitHub Release path.
- Plugin packages must be checked against SHA-256 values.
- Archive entries must match the plugin manifest.
- Invalid metadata or packages must fail verification.
- Previously published releases must not be silently replaced.
- Failed tests must block release publication when release automation is implemented.
- CI uses read-only permissions and must not receive publishing credentials.

## Documentation

- [Marketplace documentation](README-marketplace.md)
- [Official plugin registry](registry.json)
- [German Language Pack manifest](languages/german/manifest.json)

## License

See [LICENSE](LICENSE) for applicable terms.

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

## Versioned translation validation

Release CI validates German against its versioned English catalog in `tests/references/german/<version>/en`. It does not require the unpublished panel changes to be pushed. A separate advisory job compares the package with published `Tyravex/panel` main and reports drift. See [translation references](tests/references/README.md) for update and local validation instructions.

## Support Center native sources

The official [Support Center](integrations/support-center/README.md) source package is available in `integrations/support-center`. Its source lock records the reviewed files; the package owns PL/EN/DE translations, database migrations and tests for service tickets and temporary access.

Native integration sources are listed separately in `native-plugins.json`. They require a compatible reviewed panel build; they are not installed by the language/theme ZIP uploader. See the plugin README for source verification, guarded synchronization, builds and administrator installation steps.

## Marketplace integration in 0.3.1

The compatible panel reads native-plugins.json together with the official package registry. Support Center appears once in Tyravex Official with Preview and confirmed lifecycle actions. Published, compiled and installed versions remain separate; a newer source release can require a panel update. Unknown/expired publication metadata is not presented as an unpublished plugin, and newer installed versions are never offered a downgrade. No migration definitions or live data are changed by this source release.

## Aurora theme source draft

The declarative theme lives in [themes/aurora](themes/aurora/README.md), separately from the panel. Its manifest owns the English fallback and EN/PL/DE plugin presentation. Version **1.0.0** is a local draft, with an installable ZIP built into the ignored `dist/` directory. It is not registered in the public Marketplace until its release is published.

```sh
node --test tests/themes/theme-plugin.test.cjs
node scripts/theme-plugin.cjs verify --theme aurora
node scripts/theme-plugin.cjs build --theme aurora
node scripts/theme-plugin.cjs verify-archive --theme aurora
```

See the theme README for manual ZIP installation and administrator-controlled availability. Rebuilding an existing version is refused; verify it or bump the source version instead.

Optional authentication source drafts: [Discord login](integrations/auth-discord/README.md) and [Google login](integrations/auth-google/README.md), both 0.1.0. They require the reviewed host authentication-provider SDK and are disabled by default. Their official native catalog entries publish source metadata; they are not standalone remote-code ZIP installers.

German Language Pack **1.2.56** adds native Left 4 Dead Co-op configuration, reviewed maps and terminal lifecycle guidance.

German Language Pack **1.2.57** adds native Project Zomboid configuration, private administrator initialization, authoritative UDP allocation and saved-shutdown guidance.

German Language Pack **1.2.58** adds private RimWorld Together bootstrap, managed allocation and console/backup guidance.

German Language Pack **1.2.59** adds native MTA:SA package, allocation, private-output and owner-resource guidance.

German Language Pack **1.2.60** adds native Clone Hero server-only, allocation, owner-settings and lifecycle guidance.

German Language Pack **1.2.61** adds Puck native configuration, shared ports and lifecycle guidance.

German Language Pack **1.2.62** adds PowerNukkitX Bedrock, NetherNet allocation, explicit license and owner-world lifecycle guidance.

German Language Pack **1.2.63** adds Sandstorm allocation, privacy and verified native lifecycle guidance.

German Language Pack **1.2.64** adds Operation: Harsh Doorstop native Steam transport and lifecycle guidance.

German Language Pack **1.2.65** adds OpenRA variants, matching-playtest guidance and private joining-password help.

German Language Pack **1.2.66** adds OpenRCT2 park files, allocation, native console and save-before-quit guidance.

German Language Pack **1.2.67** adds ClassiCube /MCGalaxy map, authenticated-account, whitelist and SQLite lifecycle guidance.

German Language Pack **1.2.68** adds JC3MP private configuration, managed UDP/HTTP ports and native console guidance.

German Language Pack **1.2.69** adds LAC stock maps, private administrator/roleplay configuration and managed UDP lifecycle guidance.

German Language Pack **1.2.70** adds Nuclear Option private configuration, FPS limits, managed UDP and verified shutdown guidance.

German Language Pack **1.2.71** adds Longvinter private native INI restoration, PvP/PvE/co-op settings, managed UDP and SIGINT130 engine-cleanup guidance.

German Language Pack **1.2.72** adds Mordhau stock startup maps, private native administrator credentials, assigned UDP and SIGINT130 engine-cleanup guidance.

German Language Pack **1.2.73** adds Renown Survival world saves, private integration metadata, assigned UDP and native SIGINT cleanup guidance.

German Language Pack **1.2.74** adds HumanitZ PvE/PvP world saves, private configuration, reviewed Linux branch and native SIGINT cleanup guidance.

German Language Pack **1.2.75** adds Plains of Pain world selection, private JSON, assigned UDP and verified native SIGINT exit-zero guidance.

German Language Pack **1.2.76** adds Rising World Unity private PvE/PvP world settings, lower HTTP query ports and verified SIGTERM exit-zero guidance.

German Language Pack **1.2.77** adds generic game-profile selection and Holdfast native Linux, private rotations, assigned UDP and verified shutdown guidance.

German Language Pack **1.2.78** adds Satisfactory initial-region, private TLS ownership, persistent-world and authenticated shutdown guidance.

German Language Pack **1.2.79** adds Eco owner-token, explicit offline-mode, assigned-port and saved-world guidance.

German Language Pack **1.2.80** adds NWN owner-module, private identity, managed checkpoint and assigned UDP guidance.

German Language Pack **1.2.81** documents separate Rust Staging installations and protected branch selection.

German Language Pack **1.2.82** adds Clusterio scoped native access, private RCON, HTTPS and persistent-world guidance.

German Language Pack **1.2.83** adds DarkMultiPlayer source runtime, game modes, native console and persistent-universe guidance.

German Language Pack **1.2.84** adds AssettoServer Freeroam/AI, legal owner-content setup, managed allocations and native shutdown guidance.

German Language Pack **1.2.85** adds the CS 1.6 Vanilla/ReHLDS profile guide and fresh-installation and shutdown requirements.

German Language Pack **1.2.86** adds the native NZ:P installation, managed UDP, console, map and shutdown guidance.

German Language Pack **1.2.87** adds Soldat native installation, managed TCP/UDP, seven game modes and output-only console guidance.

German Language Pack **1.2.88** adds native SRB2 dedicated-server guidance with pinned source, non-music assets, assigned UDP, console and deployment limits.

German Language Pack **1.2.89** adds Sven Co-op guidance for the pinned native runtime, managed UDP, Steam/VAC, private console, retained owner files and deployment limits.

German Language Pack **1.2.90** explains the bounded 50-definition Egg import batches used with larger Marketplace catalogs.

German Language Pack **1.2.91** adds SuperTuxKart requirements and localized race-mode/difficulty choices, keeping language-pack and host versions independent.

German Language Pack **1.2.92** adds Teeworlds installation, mode/map choices and documented security boundaries. Host and language-pack versions remain independent.

German Language Pack **1.2.93** adds RAGECOOP stock FreeRoam, maintained .NET runtime and allocation guidance. Language and host release versions remain independent.
