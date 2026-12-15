# Feedback Portal Agent Native

Private same-origin staff conversation sidecar. Core **0.146.5** and Toolkit
**0.13.5** own chat, threads, model execution and durable approvals. The portal
owns identity, roles, feedback and mutations.

Follow [../INSTALL.md](../INSTALL.md) for the complete tested topology,
configuration, migrations and startup. Use Node 24.18.0 / pnpm 10.33.2.
The sidecar uses only AGENT_NATIVE_DATABASE_URL, never the portal database.
Provider keys/settings live in the portal and are resolved through the signed,
request-bound, fresh-session-validated host configuration API.

The model provider seam remains `FeedbackAgentTenantProvider`; the default
implementation resolves installation overrides/environment through the host.
Default model: `deepseek/deepseek-v4.1-flash-1214` on OpenRouter. Frontend model labels
are informational; the server resolver always selects the actual model.

Tickets are consumed once within 60 seconds. Sidecar cookies are HttpOnly,
SameSite Strict, production Secure and scoped to /agent-native, with 15-minute
sessions. Each request validates fresh product identity and role; logout revokes
access generations. Conversation owner aliases are stable per namespace and
actor, not real emails shared across installations.

Actions carry signed actor/namespace/body/nonce/lineage evidence and idempotency
keys. Proposals and exact cohorts are immutable. Every business write needs
Core’s durable human approval, product flags and fresh stale/role checks.
Bulk work is capped at 200 exact saved issues. Replays return original results.

Only query-feedback, get-feedback-issue, list-feedback-resources,
prepare-feedback-operation and execute-feedback-operation are exposed.
Framework actions, arbitrary integrations/configuration, sharing, shell/code,
MCP and A2A are blocked. Do not expose port 8100 publicly or bypass the host.
