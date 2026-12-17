# German Language Pack 1.2.15

**Local draft — not published.** The public registry continues to point to the existing immutable 1.2.14 release.

- Translate private service groups, group colors, drag-and-drop and keyboard organization controls.
- Translate natural name/date/custom sorting, installation/ownership/favorites filters, account synchronization, undo and revision-conflict feedback.
- Describe node-location flags on service cards without changing service permissions or exposing node addresses.
- Include the already prepared plugin-aware panel reset descriptions, cleanup phases and recovery errors.
- Snapshot all 33 current English modules (5393 string keys) under `tests/references/german/1.2.15/en` for reproducible release validation.

## Verification

```powershell
./tests/Test-Translations.ps1
./tests/Test-Translations.ps1 -PanelRoot ../panel
./tests/Test-TranslationValidation.ps1
./tests/Test-Manifest.ps1
./tests/Test-Archive.ps1
./tests/Test-Registry.ps1
./scripts/build-language-plugin.ps1 -Language german
node scripts/check-language-host.cjs --panel-root ../panel --package dist/tyravex.language.german-1.2.15.zip
```

The ZIP can be reviewed and installed manually in a compatible panel. Preparing it does not install or activate it, change a database, publish a GitHub Release, or modify the official Marketplace registry. Before publication, verify the immutable downloadable ZIP and SHA-256, then update the registry to those actual release bytes. Earlier release archives and reference inventories remain unchanged.
