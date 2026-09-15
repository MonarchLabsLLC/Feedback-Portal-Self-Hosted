# Agent Native sidecar

Read ../AGENTS.md and ../INSTALL.md first. This isolated app uses Core 0.146.5
and Toolkit 0.13.5; retain their supported public APIs and license notices.
Do not copy or replace framework authentication, chat or conversation internals.

Use Node 24.18.0 and pnpm 10.33.2. Run `pnpm install --frozen-lockfile`,
`pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm agent-native:doctor`.
A private .env with separate database, distinct secrets and exact host origin
is required for checks/startup. No provider keys belong in this environment.

The host is authoritative for identity, data, roles and mutations. Keep the
request-bound session alias used for conversation ownership. Provider resolution
must use the signed fresh-session-validated host endpoint; no ambient identity
or environment-key fallback. Only five Feedback Portal business actions exist;
every write requires immutable preparation and durable human approval.

Keep sidecar ports private, loopback bridge traffic, same-origin hosting and
all blocked framework/code/configuration/sharing/protocol surfaces. Root product
help remains in the portal’s authenticated User Guide. Run ownership, revocation,
signature/replay and actual-framework conversation-isolation tests after changes.
