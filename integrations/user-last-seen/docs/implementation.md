> Source boundary (0.2.0): all executable runtime, full business DTOs, frontend views and tests now live under the plugin-owned backend/frontend roots. This source package plugs into generic Plugin API 1; host entry imports are generated from the reviewed content lock. Installation, lifecycle, authorization and business behavior described below remain explicit.

# User Last Seen

`tyravex.user-last-seen` is a bundled native plugin, version 0.2.0. Its source is
compiled into the panel; installing it explicitly registers the plugin and its
own PostgreSQL schema. It is not a downloadable language/theme ZIP.

## What the date means

The date represents successful authentication after the session and both tokens
are ready. Accounts using MFA are recorded only after the second factor succeeds.
Invalid passwords, pending/failed MFA, token refreshes and an open browser tab do
not advance the date. Optional recording failures do not prevent authentication.

No historical dates are inferred from account creation, session activity or audit
logs. A missing date means **No data**, rather than **Never logged in**. A long
session can remain active even when its last login is several days old.

## Interface and permissions

Marketplace provides a clearly marked example preview before installation.
The Plugins page lists registered installations only; a bundled source package
does not create an installed row, affect category counters or enable the feature.
Once installed and enabled, administrators with both `user:read` and
`user-last-seen:read` see a last-login column and a field in user details. Relative
dates have an exact timestamp and timezone in their tooltip.

User-list filters select unknown dates or known logins older than 7, 30 or 90 days.
Sorting and filtering run before server pagination; unknown dates sort last.
Ordinary account information remains available under the existing `user:read`
permission. Without the plugin grant, last-login fields and capability metadata
are omitted, and explicit private filter/sort requests are rejected.

Translations belong to `plugin.tyravex.user-last-seen` and ship with the plugin in
English, Polish and German. They do not require a new release of the German core
language pack.

Its own JSON manifest provides the English display name and description plus
Polish and German variants. Those strings are not stored in a panel-owned
plugin catalog. The metadata-only 0.2.0 release explicitly retains compatibility
with an installed 0.1.0 registration; it does not upgrade registrations or alter
tracking tables automatically.

## Installation and data

Installation requires `plugin:read`, `plugin:manage` and explicit confirmation of
the plugin ID. Its reviewed migration creates `plugin_user_last_seen.migrations`
and `plugin_user_last_seen.logins`, with one timestamp per account, a cascading
account foreign key and an index for date filtering. Only the existing Owner role
receives the new plugin permission automatically. No separate role is created.

Disabling the plugin suspends recording and reading. Stored role assignments
remain intact, while effective login/JWT permissions omit the inactive grant.
Disabling or uninstalling is serialized with in-flight reads and writes.

Uninstallation requires disabling first. By default it preserves plugin data;
deleting data is a separate explicit choice. Data removal is restricted to the
plugin schema and uses RESTRICT, so unexpected external dependencies abort the
transaction. Existing Support Center schema and migration checksums are preserved.

Installing this plugin does not apply outstanding Prisma migrations. Changes to
the application database and restarting the running backend require separate
operator approval. The local example preview does not install anything or query
user accounts.

## Verification

Tests cover password and MFA completion, refresh exclusion, optional failure
handling, immediate permission suspension, SQL input validation, filtered and
sorted pagination, missing-data behavior, plugin lifecycle and existing Support
Center compatibility. Database tests run only through the temporary PostgreSQL
and Redis runner; the application database is not used.

Verified locally on 4 December 2026:

- Backend: 354 suites / 3,069 unit and HTTP tests passed.
- Temporary PostgreSQL/Redis: 43 suites / 211 tests passed, including 10 new
  User Last Seen data/lifecycle tests. Owned test containers were removed.
- Frontend: 203 test files / 976 tests and the production build passed.
- Backend compilation passed into an isolated task artifact directory.
- New module ESLint checks passed; no Git commit or publication was performed.

The implementation is ready for local installation after separate approval. The
agent has not installed this plugin in the application database. Preparing its
source package in `tyravex-plugins` does not publish it or install its schema.
