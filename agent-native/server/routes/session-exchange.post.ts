import { createError, defineEventHandler, readBody, setResponseHeader } from "h3";
import { z } from "zod";
import { exchangeFeedbackPortalTicket } from "../lib/feedback-portal-bridge.js";
import { assertFeedbackSidecarBrowserOrigin } from "../lib/browser-origin.js";
import {
  setFeedbackPortalAgentSession,
} from "../lib/session-cookie.js";

const bodySchema = z.object({ ticket: z.string().min(32).max(512) }).strict();

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  assertFeedbackSidecarBrowserOrigin(event);
  const parsed = bodySchema.safeParse(await readBody(event));
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Invalid session ticket" });
  }
  const { sessionId, session } = await exchangeFeedbackPortalTicket(parsed.data.ticket);
  setFeedbackPortalAgentSession(event, sessionId, session);
  return { ok: true };
});
