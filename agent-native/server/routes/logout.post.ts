import { defineEventHandler, setResponseHeader } from "h3";
import { clearFeedbackPortalAgentSession, verifiedFeedbackSessionIdentity } from "../lib/session-cookie.js";
import { revokeFeedbackPortalSession } from "../lib/feedback-portal-bridge.js";
import { assertFeedbackSidecarBrowserOrigin } from "../lib/browser-origin.js";

export default defineEventHandler(async (event) => {
  assertFeedbackSidecarBrowserOrigin(event);
  setResponseHeader(event, "Cache-Control", "no-store");
  // guard:allow-env-credential — public deployment origin used only for exact CORS
  const hostOrigin = process.env.VITE_FEEDBACK_AGENT_HOST_ORIGIN?.trim();
  if (hostOrigin) {
    setResponseHeader(event, "Access-Control-Allow-Origin", new URL(hostOrigin).origin);
    setResponseHeader(event, "Access-Control-Allow-Credentials", "true");
    setResponseHeader(event, "Vary", "Origin");
  }
  const identity = verifiedFeedbackSessionIdentity(event);
  if (identity) await revokeFeedbackPortalSession(identity.sessionId, { email: identity.email, tenantId: identity.tenantId });
  clearFeedbackPortalAgentSession(event);
  return { ok: true };
});
