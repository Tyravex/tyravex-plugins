# German Language Pack 1.2.13

- Publish the accumulated German translations through the official Marketplace registry.
- Declare plugin API v1 compatibility in both the packaged manifest and registry.
- Preserve plugin-owned English, Polish and German display metadata.
- Validate registry metadata against the exact release ZIP and its SHA-256 checksum.

This declarative language pack has no executable extension code and declares no
minimum panel release (`minimumPanelVersion: "0.0.0"`). The host must implement
plugin API v1. Translation coverage is verified separately against the immutable
1.2.13 English reference; missing strings in later panels use the panel fallback.

In the panel, refresh Marketplace and select **Plugins > Check for updates**.
Existing installations can review and apply the update without reinstalling the panel.
