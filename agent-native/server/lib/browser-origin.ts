import { createError, getHeader, type H3Event } from "h3";
export function assertFeedbackSidecarBrowserOrigin(event: H3Event) {
  // guard:allow-env-credential — exact public host origin, not a credential
  const configured = process.env.FEEDBACK_AGENT_HOST_ORIGIN || process.env.VITE_FEEDBACK_AGENT_HOST_ORIGIN;
  if (!configured || getHeader(event, "origin") !== new URL(configured).origin) throw createError({ statusCode: 403, statusMessage: "Exact Feedback Portal browser origin required" });
}
