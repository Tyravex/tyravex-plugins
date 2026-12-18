# German Language Pack 1.2.16

**Local draft — not published.** The public registry and all earlier release archives remain unchanged.

- Translate the reorganized administrator settings: overview, accounts and access, personalization, SMTP and resource presets, backups and retention, maintenance, and administrative alerts.
- Cover compact configuration editors, settings search, configuration-state summaries, contextual help and per-section access feedback.
- Add the dedicated system-operation history with kind/status filters, pagination, safe result summaries, and separate mail, backup and system-read permission scopes.
- Describe private administrative alert tests and their informational notifications, plus SMTP connection verification before enabling delivery.
- Translate the two-column personalization workspace, live menu/login/footer previews, draft summary, expandable login-background/footer settings, and theme-management links.
- Translate the tabbed personalization editor, separate branding/theme/start-page settings, and live header preview.
- Translate branding history and restoration, image storage limits and explicit cleanup, reviewed concurrent changes, and theme palette contrast checks.
- Preserve existing private service groups, node-location flags and plugin-aware reset translations.
- Snapshot all 33 current English modules (5556 string keys) under `tests/references/german/1.2.16/en` for reproducible validation. The 1.2.15 reference and ZIP are preserved byte for byte.

## Verification

```powershell
./tests/Test-Translations.ps1
./tests/Test-Translations.ps1 -PanelRoot ../panel
./tests/Test-TranslationValidation.ps1
./tests/Test-Manifest.ps1
./tests/Test-Archive.ps1
./tests/Test-Registry.ps1
./scripts/build-language-plugin.ps1 -Language german
node scripts/check-language-host.cjs --panel-root ../panel --package dist/tyravex.language.german-1.2.16.zip
```

The ZIP is available for local review and manual installation only. Preparing it does not install or activate the language, change a database, publish a release or update the Marketplace registry. Publication requires a separate decision and verification of the actual downloadable archive and SHA-256.
