import { createHmac, timingSafeEqual } from "node:crypto";
import type { AuthSession } from "@agent-native/core/server";
import { deleteCookie, getCookie, setCookie, type H3Event } from "h3";
import { validateFeedbackPortalSession } from "./feedback-portal-bridge.js";
import { bindFeedbackSession } from "./session-binding.js";
import { feedbackFrameworkSession } from "./framework-identity.js";

const COOKIE_NAME = "feedback_agent_session";
const COOKIE_ISSUER = "feedback-portal-agent-session";
const COOKIE_AUDIENCE = "feedback-portal-agent-sidecar";
const SESSION_SECONDS = 15 * 60;

type SessionClaims = AuthSession & {
  sessionId: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
};

function sessionSecret(): string {
  // guard:allow-env-credential — deployment-only cookie signing secret, never a user credential
  const value = process.env.FEEDBACK_AGENT_SESSION_SECRET?.trim();
  if (!value || value.length < 32) {
    throw new Error(
      "FEEDBACK_AGENT_SESSION_SECRET must be at least 32 characters",
    );
  }
  // guard:allow-env-credential — compare independent deployment-only bridge signing boundary
  const bridgeSecret = process.env.FEEDBACK_AGENT_BRIDGE_SECRET;
  // guard:allow-env-credential — compare independent deployment-only framework signing boundary
  const frameworkSecret = process.env.BETTER_AUTH_SECRET;
  if (
    value === bridgeSecret ||
    value === frameworkSecret ||
    (bridgeSecret && frameworkSecret && bridgeSecret === frameworkSecret)
  ) {
    throw new Error(
      "Agent session, bridge, and framework secrets must all be different",
    );
  }
  return value;
}

function sign(payload: Omit<SessionClaims, "iss" | "aud" | "iat" | "exp">) {
  const now = Math.floor(Date.now() / 1_000);
  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" }),
  ).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iss: COOKIE_ISSUER,
      aud: COOKIE_AUDIENCE,
      iat: now,
      exp: now + SESSION_SECONDS,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", sessionSecret())
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

function verify(token: string): SessionClaims | null {
  const [header, body, signature, extra] = token.split(".");
  if (!header || !body || !signature || extra) return null;
  const expected = createHmac("sha256", sessionSecret())
    .update(`${header}.${body}`)
    .digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  try {
    const parsedHeader = JSON.parse(
      Buffer.from(header, "base64url").toString(),
    );
    const claims = JSON.parse(
      Buffer.from(body, "base64url").toString(),
    ) as SessionClaims;
    const now = Math.floor(Date.now() / 1_000);
    if (
      parsedHeader.alg !== "HS256" ||
      parsedHeader.typ !== "JWT" ||
      claims.iss !== COOKIE_ISSUER ||
      claims.aud !== COOKIE_AUDIENCE ||
      !Number.isInteger(claims.exp) ||
      !Number.isInteger(claims.iat) ||
      claims.exp - claims.iat > SESSION_SECONDS ||
      claims.exp <= claims.iat ||
      claims.exp <= now ||
      claims.iat > now + 15 ||
      typeof claims.email !== "string" ||
      typeof claims.sessionId !== "string" ||
      typeof claims.userId !== "string" ||
      typeof claims.orgId !== "string" ||
      typeof claims.orgRole !== "string"
    ) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export async function getFeedbackPortalAgentSession(
  event: H3Event,
): Promise<AuthSession | null> {
  const token = getCookie(event, COOKIE_NAME);
  if (!token) return null;
  const claims = verify(token);
  if (!claims) return null;
  try {
    const { session } = await validateFeedbackPortalSession(claims.sessionId, {
      email: claims.email,
      tenantId: claims.orgId!,
    });
    if (
      session.userId !== claims.userId ||
      session.email !== claims.email ||
      session.orgId !== claims.orgId
    ) {
      return null;
    }
    const frameworkSession = feedbackFrameworkSession(session);
    bindFeedbackSession({
      sessionId: claims.sessionId,
      email: session.email,
      tenantId: session.orgId!,
      frameworkEmail: frameworkSession.email,
    });
    return frameworkSession;
  } catch {
    // Product-owned session validation is authoritative and fail-closed. A
    // revoked session or unavailable Feedback Portal bridge cannot authorize direct
    // access to the sidecar with an otherwise valid stateless cookie.
    return null;
  }
}

export function setFeedbackPortalAgentSession(
  event: H3Event,
  sessionId: string,
  session: Required<
    Pick<AuthSession, "userId" | "email" | "name" | "orgId" | "orgRole">
  >,
) {
  setCookie(event, COOKIE_NAME, sign({ ...session, sessionId }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/agent-native",
    maxAge: SESSION_SECONDS,
  });
}

export function clearFeedbackPortalAgentSession(event: H3Event) {
  deleteCookie(event, COOKIE_NAME, {
    path: "/agent-native",
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
  });
}

export function verifiedFeedbackSessionIdentity(event: H3Event) {
  const token = getCookie(event, COOKIE_NAME);
  const claims = token ? verify(token) : null;
  return claims
    ? {
        sessionId: claims.sessionId,
        email: claims.email,
        tenantId: claims.orgId!,
      }
    : null;
}
