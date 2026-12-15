# Feedback Portal — Self-Hosted

An MIT-licensed feedback portal for one business, its users, and its products.
Collect ideas and bugs, organize feedback, and optionally let staff work with
an approval-gated OpenRouter assistant.

This is a **90% starter**, not a managed SaaS service. Bring your own hosting,
database, identity provider and optional integrations. Your Codex or Claude
Code agent can adapt authentication and business-specific behavior for your
existing SaaS platform. There is no default privileged account, centrally
hosted customer provisioning, or email/password login system.

## What’s included

- Four-step feedback submission, filtering, voting, comments and watching.
- Staff triage, Kanban, assignment, moderation, internal notes and duplicate merging.
- Private helpdesk-classified tickets and optional email replies.
- Shipped-feedback changelog with optional AI drafting.
- Light/dark themes, responsive layouts, and an authenticated User Guide in the avatar menu.
- Admin → AI Settings: encrypted provider-key overrides, masked reads and provider tests.
- Optional Agent Native dock with persistent staff conversations and immutable approvals.

The agent can search feedback, inspect a ticket, list resources, prepare an
operation and execute an approved proposal. Bulk work is limited to exact saved
cohorts of 200 tickets. It cannot run code, deploy software, manage users, delete
tickets, or manipulate member votes.

## Stack and requirements

Next.js 16, React 19, TypeScript, Tailwind, Prisma 7 and PostgreSQL 17 with
pgvector. Agent Native uses Core **0.146.5** and Toolkit **0.13.5** in an isolated
sidecar with its own database. Security-patched supporting dependencies are
locked separately.

Use **Node 24.18.0**, **npm 11.16.0** for the portal, and **pnpm 10.33.2** for the
sidecar. Commit and honor both lockfiles. An OIDC provider must support discovery,
authorization code + S256 PKCE, signed ID tokens and verified email claims.

## Quick start

Read [INSTALL.md](INSTALL.md) before connecting any database.

```bash
git clone https://github.com/MonarchLabsLLC/Feedback-Portal-Self-Hosted.git
cd Feedback-Portal-Self-Hosted
cp .env.example .env
# Edit private .env: database, exact origin, OIDC, session secret and owner address.
npm ci
npm run db:migrate
npm run db:bootstrap
npm run build
npm start
```

For local development, use `npm run dev` and an explicitly configured local
OIDC provider. A missing provider shows a setup message and denies authenticated
access. The optional development-account button requires explicit opt-in, an
existing database account and development mode; it never creates an admin and
is unavailable in production.

At the first valid OIDC sign-in by the explicit verified owner address, the
portal bootstraps that owner once. Other new identities are members. Add your
applications under Admin → Applications. Database-controlled staff roles and
assignment targets are separate; see the installation guide.

The shipped agent enable/write/consequential flags are all **false**. Start
with the portal alone, then deliberately activate the private sidecar using
the full-stack instructions. Never point this release at another installation’s
database, session secrets, identity client or deployment.

## Optional integrations

- **OpenRouter:** text enhancement, changelog drafting and Agent Native.
  Default text/agent model: [DeepSeek V4.1 Flash 1214](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214),
  `deepseek/deepseek-v4.1-flash-1214`.
- **OpenAI:** existing voice transcription and semantic candidate discovery.
  Discovery requires previously indexed 1536-dimensional embeddings; this release
  does not include a production indexing/backfill worker.
- **Google Cloud Storage:** private attachments with short-lived signed access.
  S3/R2 storage adapters are not included.
- **Resend:** optional notifications and staff helpdesk replies using a verified sender.
  SMS and other email delivery adapters are not included.

Saved AI settings override environment fallback. Keys are AES-256-GCM encrypted
with an independent deployment-owned encryption key. Without that key, credential
persistence is disabled and environment configuration is used. Clearing an
override restores the environment value, not necessarily an empty key. Ordinary
feedback works without optional provider keys.

## Hosting choices

**Node or Docker:** run the portal and Agent Native in the same machine/process
network namespace, with loopback-only bridge traffic and a same-origin
`/agent-native` proxy. Use separate database credentials and private sidecar
ports. Put HTTPS in front of the portal.

**Vercel:** supported for the **portal only, with Agent Native disabled**.
Use a pooled PostgreSQL URL, a small connection pool, reviewed migrations outside
request functions, and respect request-size/time limits. Voice recordings may
need to be smaller. Vercel does not provide the long-running same-machine sidecar
topology described here. Full Vercel-plus-remote-sidecar support is future
customization, not an advertised working configuration.
See [Vercel’s backend constraints](https://vercel.com/docs/frameworks/backend#adapting-to-serverless-and-fluid-compute).

## Security boundaries

Each installation has an internal organization ID as its data namespace; all
business data stays scoped to the authenticated namespace. Roles come from the
database. No browser-supplied or identity-provider administrator claim grants
portal privileges.

Agent Native owns conversations and durable human approvals; the portal owns
users, feedback, authorization and mutations. The sidecar never reads the
portal database. One-time tickets, short-lived sessions, signed actor-bound
requests, replay nonces, fresh permission checks, immutable proposals and
idempotent per-target execution protect the bridge. Outages fail closed.

AI providers receive the text/audio needed for the selected feature. Operators
are responsible for privacy notices, lawful processing, provider terms,
identity-provider security, backups, retention, storage permissions, HTTPS,
rate limiting and dependency updates. Never put secrets into tickets or chat.

## Customize with your agent

Give Codex or Claude Code [AGENTS.md](AGENTS.md) and [INSTALL.md](INSTALL.md).
Ask it to connect your existing login through the documented authentication
adapter, configure your products and branding, and run the verification commands
before release. Do not bypass role checks, approval gates or namespace isolation
to make an integration “easier.”

Product help is in the authenticated **User Guide**, accessible from the avatar
menu. Update that surface when customizing user-visible workflows.

## Limitations

- No managed hosting, subscriptions, per-customer provisioning, or password login.
- OIDC sessions expire with the ID token (maximum eight hours); sign in again.
  No refresh-token lifecycle is included.
- User-role administration is database/operator-controlled in this starter.
- Helpdesk classification is a staff operation; installers can add their own
  private-support submission adapter.
- Semantic discovery is optional candidate finding, never an exhaustive count.
- Interrupted agent writes require reconciliation; a fresh proposal is not a
  safe automatic retry of uncertain work.
- Optional email/storage/AI delivery failures do not erase an already applied
  feedback mutation; agent results disclose notification warnings.
- Operational hardening and business-specific integrations remain installer work.

## Development

```bash
npm test
npm run test:feedback-agent
npx prisma validate
npm run lint
npm run build
cd agent-native
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm agent-native:doctor
```

Integration suites intentionally require disposable loopback databases; see
INSTALL.md. Never run them against live data.

## License

[MIT](LICENSE), copyright 2026 MonarchLabs LLC.

See [third-party notices](THIRD_PARTY_NOTICES.md) before redistributing built
images: one Agent Native transitive package has unestablished license metadata.
This repository publishes source, not a prebuilt dependency/binary distribution.
Third-party packages, fonts and Agent Native assets retain their own
licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
