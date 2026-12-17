# Declarative theme plugins

Theme packages belong to this repository. The panel only validates, installs and applies their tokens; it does not hardcode these palettes or their translated plugin names. Each manifest includes its own EN/PL/DE presentation.

| Theme | Style | Status |
| --- | --- | --- |
| [Aurora](aurora/README.md) | Deep blue with teal highlights | Local draft 1.0.0 |
| [Obsidian](obsidian/README.md) | Neutral charcoal with violet highlights | Local draft 1.0.0 |
| [Emerald](emerald/README.md) | Forest green with emerald highlights | Local draft 1.0.0 |
| [Ocean](ocean/README.md) | Navy blue with cool blue highlights | Local draft 1.0.0 |

Use the per-theme build instructions to prepare installable ZIPs. An administrator installs a verified package and enables its palette; users choose only from available themes. No palette is enabled by merely building its source.

Obsidian, Emerald and Ocean include contrast tests for primary, secondary and accent text on each surface, and white labels on primary buttons. Runtime layout structure, fixed illustration colors and service artwork remain owned by the panel.

The official package registry must contain only releases whose immutable assets have actually been published and verified. These drafts are intentionally absent from that registry.

## Preview palettes locally

Run `node scripts/preview-themes.cjs`, then open `dist/theme-preview.html` in a browser. The standalone preview reads the actual theme manifests, switches palettes and plugin descriptions in EN/PL/DE, and uses sample service data. It does not connect to the panel, install a plugin, access a database or change account preferences. The preview is generated under ignored `dist/`; it is not included in plugin ZIPs.
