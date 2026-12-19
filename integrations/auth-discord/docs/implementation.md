# Provider boundary

The package owns fixed provider endpoints, identity mapping, metadata, translations and its singleton configuration schema. The host owns session admission, linking, challenges and the common audited OAuth adapter. Callbacks use state, PKCE, a browser binding and an exact server-configured URI. Only the fixed Discord user endpoint can supply the subject; verified email is required but never used for account lookup.

Secrets are encrypted at rest; access tokens remain in the exchange and are not persisted. No Discord bot is started. Network responses are bounded and redirects are rejected. Provider configuration revision and enabled/installed state are rechecked before admitting a session, including after MFA.
