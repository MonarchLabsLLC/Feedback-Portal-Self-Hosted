# Agent instructions — Feedback Portal Self-Hosted

This is a portable open-source starter for one installation/business, many
users and products. Read README.md and INSTALL.md completely before installing
or customizing it. Never infer permission to deploy, provision paid services,
connect a live database, send email or publish user data.

## Runtime and verification

- Node 24.18.0; portal npm 11.16.0; sidecar pnpm 10.33.2.
- Root: `npm ci`, `npm run dev`, `npm test`, `npx prisma validate`,
  `npm run lint`, `npm run build`.
- Database: reviewed `prisma migrate deploy`, then `npm run db:bootstrap`.
  Bootstrap creates only the empty installation namespace.
- Sidecar: `cd agent-native && pnpm install --frozen-lockfile`, then
  `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm agent-native:doctor`.
- Follow INSTALL.md for separate disposable integration databases and Node/Docker
  startup. Do not run integration suites against live data.
- Keep all provider keys, .env files, credentials, logs, generated clients,
  customer fixtures and build artifacts out of commits and diagnostics.
- Inspect branches/worktrees and preserve unrelated work. No destructive Git
  operations or deployment without explicit operator authorization.

## Product architecture

Next.js App Router, React, Prisma/PostgreSQL + pgvector. `src/lib/auth.ts`
resolves an encrypted server session to the database user on every call.
The internal `tenantId` is the installation namespace, not a hosted SaaS
provisioning mechanism. Every query/mutation must retain namespace checks.

- Members participate; support/admin/superadmin operate staff feedback.
- Titles/bodies and application/team/AI configuration require admin/superadmin
  except the existing member ownership-based edit rules.
- Do not grant privileges from request bodies, URL parameters, browser context,
  AI output, or OIDC role claims.
- Optional integrations must fail safely without blocking manual feedback.
- Use shared `src/lib/feedback-operations.ts` for manual and agent mutations;
  preserve event, notification, merge and changelog semantics.
- Private helpdesk tickets and attachments are creator/staff scoped. Keep GCS
  private; never add a make-public path.
- Product help belongs in `src/app/user-guide/page.tsx`, linked from the avatar
  menu. Update it with user-visible changes; no external documentation site.

## Authentication adapter contract

The provided installer-owned OIDC adapter validates discovery, issuer, signature,
state, nonce, S256 PKCE, expiration, subject and verified email. It then derives
a stable server-side identity ID and provisions the user in the configured
namespace. The explicit owner bootstrap address is promoted once, under a
database lock; later sign-ins preserve database roles.

To connect an existing SaaS login, replace the server-side validated identity
adapter, not the authorization boundary:

1. Validate the platform’s signed identity/session server-side, including
   issuer/audience, freshness and revocation as appropriate.
2. Map a stable subject and issuer to `User.authProviderId` in the configured
   installation. Do not use email alone as a stable subject.
3. Resolve `User.role` and `tenantId` from the database. Keep ownership bootstrap
   explicit and one-time; never promote because of browser input.
4. Create `feedback_session` through the server session helpers, with an explicit
   expiration and a supported adapter type; update `getCurrentSession` validation
   together if introducing a new adapter.
5. Preserve logout/session revocation, API authentication, role checks and
   namespace isolation. Add mocked integration/security tests.
6. Document provider prerequisites and update the in-app User Guide.

No password system is included. Development login must remain disabled by
default, explicit, non-automatic and impossible in production.

## AI configuration

All remaining text generation uses the shared OpenRouter resolver in
`src/lib/ai/settings.ts` and `openrouter.ts`. Default text/agent model:
`deepseek/deepseek-v4.1-flash`. OpenAI is optional for transcription/embeddings.

Saved provider keys are AES-256-GCM encrypted, with namespace/provider authenticated
data and an independent deployment key. Reads return masked state only. Clearing
a saved override restores environment fallback. No encryption key means no
credential persistence. Never store keys in React state, chat, URLs, logs or
errors. Tests must use fixed official endpoints or mocks—not arbitrary URLs.

## Agent Native

Core 0.146.5 and Toolkit 0.13.5 own chat, threads, authentication orchestration,
model execution and durable approvals. Use only supported public exports,
configuration, actions, design tokens and host slots. Read the framework’s
installed documentation before changing framework-facing behavior; never copy
or patch its auth/chat internals.

The isolated sidecar uses only its own database. It gets AI configuration through
a signed, request-bound, freshly validated host session; never connect it to
the portal database or add an environment credential bypass.

Keep exactly five business actions: query-feedback, get-feedback-issue,
list-feedback-resources, prepare-feedback-operation, execute-feedback-operation.
Every write needs an immutable preview and durable human approval. Preserve
one-time tickets, 15-minute sessions, exact-origin messaging, body hashes,
nonces, actor/namespace/thread/run/turn binding, role checks, 200-ticket saved
cohorts, expiry/stale checks and retry idempotency. Keep code/terminal/MCP/A2A,
direct framework actions, sharing and configuration surfaces blocked.

Ship enable/write/consequential flags disabled. Enabling the proxy changes
build configuration; rebuild and test deliberately. Remote sidecar/serverless
topology is not supported by this starter.
