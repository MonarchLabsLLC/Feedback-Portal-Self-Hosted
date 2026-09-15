import { createHash, createHmac, randomBytes } from "node:crypto";
import type { ActionRunContext } from "@agent-native/core/action";
import { requireFeedbackSessionBinding } from "./session-binding.js";

const SERVICE_ISSUER = "feedback-portal-agent-sidecar";
const SERVICE_AUDIENCE = "feedback-portal-product-bridge";

type BridgeIdentity = { email: string; tenantId: string };
type BridgeEnvName =
  "FEEDBACK_AGENT_BRIDGE_SECRET" | "FEEDBACK_PORTAL_INTERNAL_URL";

function requiredEnv(name: BridgeEnvName): string {
  let value: string | undefined;
  if (name === "FEEDBACK_AGENT_BRIDGE_SECRET") {
    // guard:allow-env-credential — deployment-only service JWT secret, never a user credential
    value = process.env.FEEDBACK_AGENT_BRIDGE_SECRET?.trim();
  } else {
    // guard:allow-env-credential — deployment-only loopback product origin, never a user credential
    value = process.env.FEEDBACK_PORTAL_INTERNAL_URL?.trim();
  }
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function internalOrigin(): string {
  const url = new URL(requiredEnv("FEEDBACK_PORTAL_INTERNAL_URL"));
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  ) {
    throw new Error("FEEDBACK_PORTAL_INTERNAL_URL must use loopback HTTP");
  }
  return url.origin;
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortValue(item)]),
    );
  }
  return value;
}

function serviceJwt(
  action: string,
  rawBody: string,
  identity: BridgeIdentity,
  lineage?: { threadId: string; runId: string; turnId: string },
) {
  const now = Math.floor(Date.now() / 1_000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: SERVICE_ISSUER,
      aud: SERVICE_AUDIENCE,
      sub: identity.email,
      org: identity.tenantId,
      action,
      bodyHash: sha256(rawBody),
      nonce: randomBytes(24).toString("base64url"),
      ...lineage,
      iat: now,
      exp: now + 30,
    }),
  ).toString("base64url");
  const signature = createHmac(
    "sha256",
    requiredEnv("FEEDBACK_AGENT_BRIDGE_SECRET"),
  )
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

async function bridgePost<T>(
  path: string,
  action: string,
  body: unknown,
  identity: BridgeIdentity,
  lineage?: { threadId: string; runId: string; turnId: string },
): Promise<T> {
  const rawBody = JSON.stringify(body);
  const response = await fetch(new URL(path, internalOrigin()), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${serviceJwt(action, rawBody, identity, lineage)}`,
    },
    body: rawBody,
    signal: AbortSignal.timeout(60_000),
  });
  const payload = (await response.json().catch(() => null)) as {
    data?: T;
    error?: { message?: string };
  } | null;
  if (!response.ok || !payload || !("data" in payload)) {
    throw new Error(`Feedback Portal bridge unavailable (${response.status}); check session and server configuration`);
  }
  return payload.data as T;
}

export function requireFeedbackPortalToolContext(
  _args: unknown,
  ctx?: ActionRunContext,
): boolean {
  return Boolean(
    ctx?.caller === "tool" &&
    ctx.userEmail &&
    ctx.orgId &&
    ctx.threadId &&
    ctx.runId &&
    ctx.turnId,
  );
}

export function requireApprovedFeedbackPortalToolContext(
  args: unknown,
  ctx?: ActionRunContext,
): boolean {
  return Boolean(
    requireFeedbackPortalToolContext(args, ctx) && ctx?.approvedToolCallKey,
  );
}

function contextIdentity(ctx?: ActionRunContext): BridgeIdentity {
  if (!requireFeedbackPortalToolContext({}, ctx)) {
    throw new Error(
      "Feedback Portal actions require an authenticated agent tool call",
    );
  }
  return { email: ctx!.userEmail!, tenantId: ctx!.orgId! };
}

export async function callFeedbackPortalAction<T>(
  action: string,
  input: unknown,
  ctx?: ActionRunContext,
): Promise<T> {
  const frameworkIdentity = contextIdentity(ctx);
  const binding = requireFeedbackSessionBinding(frameworkIdentity);
  const identity = { email: binding.email, tenantId: binding.tenantId };
  const body = {
    action,
    actor: identity,
    context: {
      sidecarSessionId: binding.sessionId,
      threadId: ctx!.threadId!,
      runId: ctx!.runId!,
      turnId: ctx!.turnId!,
      ...(ctx!.approvedToolCallKey
        ? { approvedToolCallKey: ctx!.approvedToolCallKey }
        : {}),
    },
    idempotencyKey: sha256(
      canonicalJson({
        action,
        input,
        email: identity.email,
        tenantId: identity.tenantId,
        threadId: ctx!.threadId,
        runId: ctx!.runId,
        turnId: ctx!.turnId,
      }),
    ),
    input,
  };
  return bridgePost<T>(
    `/api/internal/agent-native/actions/${encodeURIComponent(action)}`,
    action,
    body,
    identity,
    {
      threadId: ctx!.threadId!,
      runId: ctx!.runId!,
      turnId: ctx!.turnId!,
    },
  );
}

export function revokeFeedbackPortalSession(
  sessionId: string,
  identity: BridgeIdentity,
) {
  return bridgePost<{ revoked: true }>(
    "/api/internal/agent-native/sessions/revoke",
    "revoke-sidecar-session",
    { sessionId, actor: identity },
    identity,
  );
}

export async function exchangeFeedbackPortalTicket(ticket: string) {
  return bridgePost<{
    sessionId: string;
    expiresAt: string;
    session: {
      userId: string;
      email: string;
      name: string;
      orgId: string;
      orgRole: string;
    };
  }>(
    "/api/internal/agent-native/session-tickets/consume",
    "consume-session-ticket",
    { ticket },
    {
      email: "session-exchange@internal.feedback-portal",
      tenantId: "session-exchange",
    },
  );
}

export async function validateFeedbackPortalSession(
  sessionId: string,
  identity: BridgeIdentity,
) {
  return bridgePost<{
    session: {
      userId: string;
      email: string;
      name: string;
      orgId: string;
      orgRole: string;
    };
  }>(
    "/api/internal/agent-native/sessions/validate",
    "validate-sidecar-session",
    { sessionId, actor: identity },
    identity,
  );
}

export function resolveFeedbackPortalConfiguration(sessionId: string, identity: BridgeIdentity) {
  return bridgePost<{ provider: "openrouter"; model: string; apiKey: string; source: "environment" | "installation" }>(
    "/api/internal/agent-native/configuration/resolve", "resolve-ai-configuration", { sessionId, actor: identity }, identity,
  );
}

export function attachmentSourceMetadata(
  attachments: ActionRunContext["attachments"],
) {
  return (attachments ?? []).map((attachment) => {
    const content = attachment.text ?? attachment.data ?? "";
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > 10 * 1024 * 1024) {
      throw new Error(`Attachment ${attachment.name} exceeds the 10 MB limit`);
    }
    return {
      name: attachment.name.slice(0, 255),
      ...(attachment.contentType
        ? { contentType: attachment.contentType.slice(0, 120) }
        : {}),
      bytes,
      sha256: sha256(content),
    };
  });
}
