# Install Feedback Portal Self-Hosted

This is one business’s self-hosted portal, with many users and applications.
It is a practical 90% starter: your Codex/Claude Code agent can connect your
existing SaaS login and complete your business-specific integrations.
No managed SaaS, password system, default privileged account or paid services
are provisioned for you.

Use a **new empty database**, your own identity client and your own secrets.
Do not reuse another portal’s database, environment or historical migrations.
Installation commands below intentionally do not deploy software anywhere.

## 1. Pinned tooling

- Node **24.18.0** (also in .nvmrc/.node-version).
- Portal package manager: **npm 11.16.0**.
- Sidecar package manager: **pnpm 10.33.2**.
- PostgreSQL **17** with the **pgvector** extension.
- Docker Engine / Compose v2 for the optional bundled path.

```bash
node --version
npm --version
npm install -g npm@11.16.0 pnpm@10.33.2
pnpm --version
```

Honor package-lock.json and agent-native/pnpm-lock.yaml. Do not update framework
versions or remove integrity checks merely to get an installation running.

## 2. Portal environment and database

```bash
cp .env.example .env
```

Edit the private .env; never commit or paste its values into chat/logs:

- DATABASE_URL: your portal database role and database.
- DATABASE_SSL=true for TLS database connections; certificates must be trusted.
- DATABASE_POOL_MAX: small per-process connection pool (default 5).
- PORTAL_ORIGIN: the exact public HTTPS origin, no path/query/credentials.
- INSTALLATION_SLUG: stable installation namespace; do not change after use.
- INSTALLATION_NAME / NEXT_PUBLIC_PORTAL_NAME: your business’s portal label.
- SESSION_SECRET: an independent random secret of at least 32 characters.

Generate each secret separately:

```bash
openssl rand -hex 32
```

Use separate database roles for the portal and sidecar. The sidecar role must not
have CONNECT/table privileges on the portal database. A PostgreSQL operator
must install pgvector in the portal database before migrations when the runtime
role is not permitted to install extensions:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

The fresh migration includes pgvector and immutable cohort/proposal/completed
execution guards. It contains no original ticket data, app-routing updates or
historical data-changing migrations. Do not use prisma db push on a live database.

## 3. Installer-owned OIDC login

Configure an OIDC provider with discovery, signed ID tokens, authorization-code
flow and S256 PKCE. Request openid/profile/email scopes. The provider must return
a stable sub and email_verified=true with the email claim.

Set:

- OIDC_ISSUER: exact issuer URL from the provider (HTTPS in production).
- OIDC_CLIENT_ID and OIDC_CLIENT_SECRET: your registered identity client.
  Confidential clients use client_secret_post; public clients can omit the
  secret if the provider permits PKCE/public-client authentication.
- OWNER_BOOTSTRAP_EMAIL: the explicit verified owner address.
- Callback: `PORTAL_ORIGIN/api/auth/oidc/callback`.
- Logout return URL: `PORTAL_ORIGIN/login`, if the provider has end-session support.

The portal verifies signature, issuer, expiry, state, nonce and PKCE, then binds
a hashed issuer+subject identity to the database user. Provider/browser role claims
are ignored. The first valid login by the exact verified owner address grants
superadmin **once**, under a database lock. Later owner logins preserve the current
database role; demotion does not silently re-promote that account.

Other new identities are members. Grant support/admin roles through your
operator-controlled database tools (for example Prisma Studio on your own database).
Team assignment targets under Admin → Team are not login users or privilege grants.
A full user-role management screen is intentionally not included in this phase.

Missing configuration denies login/API access and shows actionable setup help.
Sessions expire with the signed ID token, at most eight hours; sign in again.
A refresh-token lifecycle is not included.

To connect an existing SaaS login, follow the server-side adapter contract in
AGENTS.md. Keep stable identity mapping, database-controlled roles, explicit
ownership, expiration, namespace scoping and logout revocation.

### Local development

Use a local test OIDC provider with `npm run dev`. PORTAL_ORIGIN can be local
HTTP outside production. OIDC_ALLOW_LOCAL_HTTP=true is an explicit development
opt-in for a loopback-only HTTP issuer; production ignores this opt-in.

An optional existing-account development button requires all of:

- NODE_ENV=development (Next dev supplies this).
- DEV_LOGIN_ENABLED=true and server-configured DEV_LOGIN_EMAIL.
- An existing user in the configured installation namespace.

It is POST-only, exact-origin checked, never automatic, never creates/promotes a
user, and is rejected in production. Leave it false in shared installations.
Prefer the OIDC path when testing authentication.

## 4. Install, migrate, bootstrap and start (Node)

```bash
npm ci
npm run db:migrate
npm run db:bootstrap
npm run build
npm start
```

Bootstrap creates only the empty organization namespace—no users, apps, tickets,
team names or credentials. Sign in as the explicit owner, then add your products
under Admin → Applications and assignment targets under Admin → Team.

For production Node hosting, put an HTTPS reverse proxy in front of the portal.
The public origin must match PORTAL_ORIGIN. Bind the private process to loopback:

```bash
npm run start:full
```

With FEEDBACK_AGENT_ENABLED=false this starts only the portal on
127.0.0.1:3000. PORT overrides the private portal port. The launcher stops its
companion process if either process exits; use your own supervisor for restart,
boot and log rotation.

A reverse proxy must preserve cookies, support streaming responses and avoid
caching authenticated pages/APIs. Example Caddy configuration for an operator’s
already configured domain:

```caddyfile
feedback.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

DNS, certificates, firewalls and production process supervision belong to the
installer. Do not publish the internal bridge or sidecar port.

## 5. Optional AI settings

Manual feedback needs no AI key. Set OPENROUTER_API_KEY privately for text
enhancement/changelog drafting. Default text and agent model:
[DeepSeek V4.1 Flash 1214](https://openrouter.ai/deepseek/deepseek-v4.1-flash-1214),
`deepseek/deepseek-v4.1-flash-1214`. FEEDBACK_TEXT_MODEL and FEEDBACK_AGENT_MODEL are
environment defaults. Models must use OpenRouter’s owner/model identifier.

OPENAI_API_KEY is optional for existing voice transcription and embedding
candidate discovery. FEEDBACK_AGENT_EMBEDDING_MODEL defaults to
text-embedding-3-small; the existing vector column is 1536 dimensions. This
release does not include a production indexing/backfill worker. Semantic
candidates disclose coverage and are not exhaustive keyword counts.

For Admin → AI Settings credential persistence, set a separately generated
64-hex-character AI_SETTINGS_ENCRYPTION_KEY (AES-256-GCM). Never reuse a session,
bridge or framework secret. Back this encryption key up separately from the DB.

- Admin/superadmin can save keys/models and use fixed official provider tests.
- Reads return masked state only. Support/members cannot access these APIs.
- Saved overrides take priority over environment fallback.
- Clear saved override restores the environment configuration.
- No encryption key: environment-only credentials; saving keys is disabled.
- Losing/changing the encryption key makes saved keys unreadable and fails
  optional AI closed. Clear or re-enter those overrides after a deliberate
  recovery; never silently fall back around an unreadable saved key.
- Save before testing; tiny OpenRouter tests may use credits.
- Agent keys/settings belong to the portal, **never the sidecar environment**.

Disclose provider processing to users and review provider terms/retention.

## 6. Optional private storage and email

### Google Cloud Storage

Use GCS_PROJECT_ID and GCS_BUCKET_NAME. Supply either private service-account
JSON via GCS_CREDENTIALS, a GOOGLE_APPLICATION_CREDENTIALS file outside source
control, or explicit GCS_USE_APPLICATION_DEFAULT_CREDENTIALS=true for workload
identity/ADC. The runtime identity must be able to sign URLs.

Keep the bucket private, use uniform bucket-level access and public-access
prevention. Grant only required object access. Configure bucket CORS for the
exact portal origin and PUT/GET/HEAD with Content-Type for signed uploads.
The portal supports JPEG, PNG, GIF, WebP, PDF, up to 10 MB. Upload URLs last
15 minutes; authenticated download links last at most 10 minutes. No S3/R2
adapter or public-ACL workflow is included. Signed links are temporary bearer
access; do not expose them in logs.

### Resend

Set RESEND_API_KEY and EMAIL_FROM using a verified sender/domain. Email is
optional; in-app feedback remains available without it. Staff helpdesk replies
use the same Resend adapter. There are no SendGrid/Twilio/SMS stub controls.
Configure deliverability, suppression, privacy and reply routing for your business.

## 7. Full portal + Agent Native (Node)

Use the **same machine/network namespace**, separate SQL databases and a
same-origin proxy. Remote/serverless sidecar topology is not supported here.

```bash
cp agent-native/.env.example agent-native/.env
cd agent-native
pnpm install --frozen-lockfile
```

Edit the private sidecar .env:

- AGENT_NATIVE_DATABASE_URL: separate persistent SQL database/role.
- BETTER_AUTH_SECRET: independent random framework bootstrap secret.
- FEEDBACK_AGENT_BRIDGE_SECRET and FEEDBACK_AGENT_SESSION_SECRET: independent
  values matching their corresponding portal variables.
- FEEDBACK_PORTAL_INTERNAL_URL: portal loopback HTTP origin (127.0.0.1:3000).
- FEEDBACK_AGENT_HOST_ORIGIN and VITE_FEEDBACK_AGENT_HOST_ORIGIN: exact
  PORTAL_ORIGIN, including scheme/port.
- HOST=127.0.0.1 and PORT=8100. Never expose this port.
- No OpenRouter/OpenAI keys in this file.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm agent-native:doctor
pnpm migrate:production
cd ..
```

Migrations run once, against the **sidecar database only**, before requests.
Core owns its conversations and schema. The portal never uses that database.

Activate deliberately:

1. Set FEEDBACK_AGENT_ENABLED=true, but leave writes/consequential flags false.
2. Set FEEDBACK_AGENT_SIDECAR_INTERNAL_URL=http://127.0.0.1:8100 and
   FEEDBACK_AGENT_SIDECAR_URL=PORTAL_ORIGIN/agent-native.
3. Rebuild the portal: `npm run build`. Enablement/proxy origin are build-time
   Next rewrite configuration; changing only runtime environment is insufficient.
4. Run `npm run start:full` behind HTTPS. Staff should see Agent; members should not.
5. Test read-only questions and source-ticket coverage first.
6. Enable FEEDBACK_AGENT_WRITES_ENABLED=true for preparing immutable previews.
7. Enable FEEDBACK_AGENT_CONSEQUENTIAL_ENABLED=true only after checking durable
   approval/replay/stale behavior. Restart processes with the changed flags.

Every agent write still requires a preview and Core’s durable human approval.
Saved exact cohorts: at most 200, account/thread-bound for one hour. Proposals:
30 minutes. Stale targets are skipped. Notification warnings do not mean the
feedback mutation was undone; do not replay to resend.

## 8. Docker / Compose

The bundled Docker image runs both processes in one container; only the portal
port is mapped to host loopback. PostgreSQL is private to the Compose network.
The sidecar still reaches the portal through 127.0.0.1:3000 and is never public.

Create both private environment files as above. In portal .env add separately
generated POSTGRES_ADMIN_PASSWORD, PORTAL_DATABASE_PASSWORD and
AGENT_DATABASE_PASSWORD. Use URL-safe passwords or percent-encode them in DSNs.
Set portal DATABASE_URL to:

`postgresql://portal_user:YOUR_PORTAL_PASSWORD@database:5432/feedback_portal`

Set sidecar AGENT_NATIVE_DATABASE_URL to:

`postgresql://agent_user:YOUR_AGENT_PASSWORD@database:5432/feedback_agent_native`

Do not grant either runtime role superuser. Initialization installs vector using
the cluster operator, creates distinct roles/databases and revokes public CONNECT.
Initialization runs only on a new empty volume; changing .env passwords does
not automatically change existing database roles.

```bash
docker compose build
docker compose up -d database
docker compose run --rm portal npm run db:migrate
docker compose run --rm portal npm run db:bootstrap
```

If explicitly enabling Agent Native, migrate from its working directory so framework configuration is
loaded correctly:

```bash
docker compose run --rm --workdir /app/agent-native portal node --env-file=.env scripts/run-agent-native.mjs --tsx scripts/migrate-production.ts
```

After the required migrations, start the application:

```bash
docker compose up -d portal
```

Add your HTTPS reverse proxy on the host to 127.0.0.1:3000. When changing agent
enablement, brand or public origin, rebuild: `docker compose build portal`,
then recreate the portal process. All shipped flags remain disabled.

Never run `docker compose down -v` on data you want to keep; it removes the DB
volume. Back up first. No automatic deployment is included.

## 9. Vercel — portal only

Keep all FEEDBACK_AGENT_* enable/write/consequential flags false and do not
configure a sidecar rewrite. Import this Next.js project, set installer-owned
portal environment variables and build with npm run build.

Use a provider-approved **pooled PostgreSQL connection URL**, trusted database
TLS, and a small DATABASE_POOL_MAX (often 1–3 per instance, according to your
provider’s budget). Run reviewed migrations/bootstrap separately with the
approved migration connection/role; never migrate on first request.

Respect current Vercel request-body/time limits. The transcription endpoint
caps recordings at 4 MB on Vercel; larger audio must be shortened or use a
custom direct-upload/async flow. Attachments upload directly to GCS.
See [Vercel backend adaptation](https://vercel.com/docs/frameworks/backend#adapting-to-serverless-and-fluid-compute).

Agent Native needs a long-running isolated server and a private loopback bridge.
Full Vercel-plus-remote-sidecar support requires customization and is not
advertised as working.

## 10. Verify, back up and troubleshoot

Run the README checks and use an **empty disposable cluster** for integration
tests. The test suites deliberately accept only:

- FEEDBACK_AGENT_TEST_DATABASE_URL:
  127.0.0.1:25432/feedback_agent_test.
- AGENT_NATIVE_DATABASE_URL (sidecar conversation suite only):
  127.0.0.1:25432/feedback_agent_sidecar_test.
- FEEDBACK_HTTP_TEST_ORIGIN=https://localhost:25430 and
  DATABASE_URL=127.0.0.1:25432/feedback_release_test for the HTTP suite.

Apply the fresh portal migration to feedback_agent_test before its suite.
The actual-framework conversation suite owns its separate disposable DB.
Run `npm run test:feedback-agent:integration` and
`npm run test:self-hosted:integration` with FEEDBACK_AGENT_TEST_DATABASE_URL.
After sidecar migration, run `pnpm test:integration` with its private test env.
The optional `tests/self-hosted-http.integration.test.ts` additionally requires
a locally started production-mode portal and the synthetic TLS-capable OIDC
helper in `tests/helpers/mock-oidc.ts` on localhost:25431; use a disposable
test certificate, not your real identity provider. Its portal environment must
use the synthetic client, owner@example.test, the named release-test DB, enabled
agent test flags and `OPENROUTER_API_KEY=synthetic-qa-never-real-provider-key`.
Inject a mocked fixed-endpoint fetch for provider tests; never use real keys.
No live service/database is accepted. This optional harness is integration
development work, not required for a member's ordinary installation.

Back up both PostgreSQL databases and attachment objects. Store environment
secrets/encryption keys separately. Test restores into a disposable installation;
review OIDC identity mapping and revoke old sessions after restoration.
Use your supervisor’s bounded log retention and never log credentials or signed
attachment URLs.

Troubleshooting:

- Setup/login denied: check exact origin, issuer discovery, client auth method,
  registered callback, verified email and session secret.
- Owner remains member: verify exact OWNER_BOOTSTRAP_EMAIL and whether one-time
  bootstrap already happened. Do not reset ownership casually.
- No applications: add them as the owner; bootstrap intentionally seeds none.
- Optional AI unavailable: inspect masked settings, source, encryption key and
  provider credits/model permissions. Never paste actual keys into errors/chat.
- Agent missing: staff role, build-time enablement, private sidecar health and
  exact origin must all be correct.
- Agent session fails: shared bridge/session secrets must match corresponding
  boundaries and all secrets must differ; outages/revocation fail closed.
- Bulk >200 or stale: narrow the exact search or prepare a fresh preview.
- Storage unavailable: check private GCS identity, signing permission, CORS and
  bucket configuration; never fix by making the bucket public.
- Email warning: check Resend/sender; the mutation may already be applied once.

Product instructions are available in the authenticated User Guide in the
avatar menu. Keep that guide updated when your agent customizes the starter.
