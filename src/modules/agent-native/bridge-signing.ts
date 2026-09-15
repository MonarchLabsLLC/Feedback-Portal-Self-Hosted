import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { configurationError, unauthorizedError } from "./errors";
import { sha256 } from "./integrity";
export { sha256, canonicalJson } from "./integrity";

const SERVICE_ISSUER = "feedback-portal-agent-sidecar";
const SERVICE_AUDIENCE = "feedback-portal-product-bridge";
const MAX_CLOCK_SKEW_SECONDS = 15;

type ServiceClaims = {
  iss: string;
  aud: string;
  sub: string;
  org: string;
  action: string;
  bodyHash: string;
  nonce: string;
  threadId?: string;
  runId?: string;
  turnId?: string;
  iat: number;
  exp: number;
};

export async function verifyAgentBridgeRequest(
  request: Request,
  rawBody: string,
  expectedAction: string,
) {
  const bearer = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");
  if (!bearer) throw unauthorizedError("Missing Feedback Agent service token");
  const claims = verifyServiceJwt(bearer);
  const nowSeconds = Math.floor(Date.now() / 1_000);
  if (
    claims.iss !== SERVICE_ISSUER ||
    claims.aud !== SERVICE_AUDIENCE ||
    claims.exp <= nowSeconds ||
    claims.iat > nowSeconds + MAX_CLOCK_SKEW_SECONDS ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > 60 ||
    claims.action !== expectedAction ||
    claims.bodyHash !== sha256(rawBody) ||
    !/^[A-Za-z0-9_-]{20,160}$/.test(claims.nonce)
  )
    throw unauthorizedError("Invalid Feedback Agent service token claims");

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw unauthorizedError("Feedback Agent request body is invalid");
  }
  if (parsed && typeof parsed === "object" && "actor" in parsed) {
    const actor = (
      parsed as { actor?: { email?: unknown; tenantId?: unknown } }
    ).actor;
    if (
      typeof actor?.email !== "string" ||
      actor.email.toLowerCase() !== claims.sub.toLowerCase() ||
      actor.tenantId !== claims.org
    ) {
      throw unauthorizedError(
        "Feedback Agent token actor does not match the request",
      );
    }
  }
  if (parsed && typeof parsed === "object" && "context" in parsed) {
    const context = (
      parsed as {
        context?: { threadId?: unknown; runId?: unknown; turnId?: unknown };
      }
    ).context;
    if (
      context?.threadId !== claims.threadId ||
      context?.runId !== claims.runId ||
      context?.turnId !== claims.turnId
    ) {
      throw unauthorizedError(
        "Feedback Agent token lineage does not match the request",
      );
    }
  }
  const now = new Date();
  await db.feedbackAgentBridgeNonce.deleteMany({
    where: { expiresAt: { lt: now } },
  });
  try {
    await db.feedbackAgentBridgeNonce.create({
      data: { nonce: claims.nonce, expiresAt: new Date(claims.exp * 1_000) },
    });
  } catch {
    throw unauthorizedError("Feedback Agent service token was replayed");
  }
  return claims;
}

function verifyServiceJwt(token: string): ServiceClaims {
  const parts = token.split(".");
  if (parts.length !== 3)
    throw unauthorizedError("Invalid Feedback Agent service token");
  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const secret = process.env.FEEDBACK_AGENT_BRIDGE_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    [process.env.FEEDBACK_AGENT_SESSION_SECRET, process.env.SESSION_SECRET, process.env.BETTER_AUTH_SECRET].includes(secret)
  )
    throw configurationError(
      "Feedback Agent bridge requires an independent signing secret",
    );
  const expected = createHmac("sha256", secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest();
  const actual = Buffer.from(encodedSignature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw unauthorizedError("Invalid Feedback Agent service token signature");
  let header: unknown;
  let payload: unknown;
  try {
    header = JSON.parse(
      Buffer.from(encodedHeader, "base64url").toString("utf8"),
    );
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    throw unauthorizedError("Invalid Feedback Agent service token encoding");
  }
  if (
    !header ||
    typeof header !== "object" ||
    (header as { alg?: unknown }).alg !== "HS256" ||
    !isServiceClaims(payload)
  ) {
    throw unauthorizedError("Invalid Feedback Agent service token payload");
  }
  return payload;
}

function isServiceClaims(value: unknown): value is ServiceClaims {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<ServiceClaims>;
  return (
    [c.iss, c.aud, c.sub, c.org, c.action, c.bodyHash, c.nonce].every(
      (item) => typeof item === "string",
    ) &&
    (c.threadId === undefined || typeof c.threadId === "string") &&
    (c.runId === undefined || typeof c.runId === "string") &&
    (c.turnId === undefined || typeof c.turnId === "string") &&
    typeof c.iat === "number" &&
    typeof c.exp === "number"
  );
}
