# Discord Sign-in

Optional reviewed native provider for Tyravex. Install through Plugins, then open Accounts and access / Login methods. Configure a Discord OAuth client and copy the exact callback URI displayed by the panel. Client secrets are encrypted with the host PANEL_SECURITY_KEY and are never returned by configuration reads.

Users explicitly link their existing Tyravex account after password and enrolled-MFA confirmation. Login never matches or creates accounts by email. Existing session admission, MFA and account-disable policies remain authoritative. Disabling the plugin blocks new logins without deleting identity bindings. Local password login remains available.

Sources are local draft 0.1.0; no Marketplace publication is implied. See [implementation](docs/implementation.md).
