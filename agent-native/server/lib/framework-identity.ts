import { createHash } from "node:crypto";
import type { AuthSession } from "@agent-native/core/server";

// Core deliberately lets email-owned conversations span organizations. Give
// BYOA a tenant/actor-specific account identity; keep real email in our private
// request binding for the authenticated product bridge only.
export function feedbackFrameworkSession(session: AuthSession): AuthSession {
  if (!session.userId || !session.orgId)
    throw new Error("A product actor and tenant are required");
  const owner = createHash("sha256")
    .update(JSON.stringify([session.orgId, session.userId]))
    .digest("hex");
  return { ...session, email: `${owner}@feedback-agent.internal` };
}
