# Translation references

German 1.1.1 is validated against the English catalog in `german/1.1.1/en`: 27 modules and 2,513 keys. This snapshot comes from the local Tyravex panel used to prepare the release; it does not claim to represent the published panel/main branch. It is test data and is never included in the plugin ZIP.

German 1.2.0 is validated against `german/1.2.0/en`: 30 modules and 4,425 keys from the local panel on 4 December 2026. The published 1.1.1 reference is preserved.

Run `pwsh -File tests/Test-Translations.ps1` and `pwsh -File tests/Test-TranslationValidation.ps1` without a panel checkout to validate a release. Validation remains strict for modules, keys, value types, placeholders, empty strings and damaged encoding. The reference directory is selected by the plugin manifest version; a missing version reference fails validation. Add a new reference when preparing a new plugin version.

For a separate strict compatibility check, pass `-PanelRoot ../panel`. Add `-Advisory` to report only catalog drift as warnings while malformed JSON, missing declared files and resource validation errors remain fatal. CI performs this comparison against panel/main as an advisory job. A difference is reported as a compatibility warning, not suppressed in the release validation.

German **1.2.15** is an unpublished local draft validated against `german/1.2.15/en`: 33 modules and 5393 string keys copied from the local panel on 17 December 2026. It includes personal service organization, node-location flags and plugin-aware reset labels. The 1.2.14 reference and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.16** is an unpublished local draft validated against `german/1.2.16/en`: 33 modules and 5556 string keys copied from the local panel on 17 December 2026. It includes the reorganized administrator settings, compact configuration editors, operation history, private alert tests, SMTP verification before enabling delivery, and the tabbed personalization editor with a live header preview. The 1.2.15 inventory/archive and public registry remain unchanged. This reference is test data and is excluded from plugin ZIPs.

German **1.2.17** is an unpublished local draft validated against `german/1.2.17/en`: 33 modules and 5650 string keys copied from the local panel on 18 December 2026. It covers personal and administrative notification scopes, account and service preferences, delivery channels, incident recovery and administrative alert rules. The 1.2.16 reference/archive and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.18** is an unpublished local draft validated against `german/1.2.18/en`: 33 modules and 5696 string keys copied from the local panel on 18 December 2026. It covers notification previews, presets, severity filters, local sound selection and volume, timezone-aware quiet hours and private toast contents. The 1.2.17 reference/archive and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.19** is an unpublished local draft validated against `german/1.2.19/en`: 33 modules and 5703 string keys copied from the local panel on 18 December 2026. It covers the shared notification timeline, event details, resource ID copying and compact inbox controls. The 1.2.18 reference/archive and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.20** is an unpublished local draft validated against `german/1.2.20/en`: 33 modules and 5718 string keys copied from the local panel on 18 December 2026. It covers the shared notification timeline, event details, resource ID copying and compact inbox controls. The 1.2.19 reference/archive and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.21** is an unpublished local draft validated against `german/1.2.21/en`: 33 modules and 5718 string keys copied from the local panel on 18 December 2026. It covers the shared notification timeline, event details, resource ID copying and compact inbox controls. The 1.2.20 reference/archive and public registry remain unchanged. This inventory is test data and is excluded from plugin ZIPs.

German **1.2.23** is an unpublished local draft validated against `german/1.2.23/en`. It adds readable configuration comparisons, fixed password-confirmation actions and the compact administrative alert overview. Its English reference contains all 33 current panel translation modules. Earlier references and archives, including 1.2.22, and the published registry are preserved.

German **1.2.24** is an unpublished local draft validated against `german/1.2.24/en`. It adds six local notification sound labels while preserving the original three, all 33 translation modules and earlier release artifacts.

German **1.2.25** is an unpublished local draft with account login-method, passkey and OAuth configuration labels. Its English reference contains all 33 current panel modules. Earlier references and archives remain unchanged.

- German 1.2.26: account login methods and security-history actions (local draft).

- German 1.2.27: host installer failure messages, current runtime requirement and localized diagnostics (local draft).

German **1.2.28** covers engine-aware Minecraft extension catalogs, game and loader version selection, and local JAR management. Its immutable 33-module English reference is used for release validation; earlier references and release archives are preserved.

German **1.2.32** covers Hytale owner device authorization, dedicated-game configuration, 7 Days to Die Steam/Epic modes, readiness, audit events and system tags. Its immutable 33-module English reference comes from the local panel prepared for 1.0.0-rc.12 on 29 December 2026. Earlier inventories and archives remain unchanged.
