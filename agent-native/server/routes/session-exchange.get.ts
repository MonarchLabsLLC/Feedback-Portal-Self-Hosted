import {
  createError,
  defineEventHandler,
  getQuery,
  setResponseHeader,
  setResponseStatus,
} from "h3";
import { z } from "zod";
import { exchangeFeedbackPortalTicket } from "../lib/feedback-portal-bridge.js";
import { setFeedbackPortalAgentSession } from "../lib/session-cookie.js";

const ticketSchema = z.string().min(32).max(512);

export default defineEventHandler(async (event) => {
  setResponseHeader(event, "Cache-Control", "no-store");
  setResponseHeader(event, "Referrer-Policy", "no-referrer");
  const parsed = ticketSchema.safeParse(getQuery(event).ticket);
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: "Invalid session ticket" });
  }

  try {
    const { sessionId, session } = await exchangeFeedbackPortalTicket(parsed.data);
    setFeedbackPortalAgentSession(event, sessionId, session);
    // React Router's Nitro adapter serializes a returned Fetch Response as
    // plain text in this filesystem route. Write the redirect to the H3 event
    // and return no value so the browser receives the actual 302 together
    // with the path-scoped session cookie.
    setResponseStatus(event, 302, "Found");
    // Nitro's generated catch-all is segment-based and does not dispatch the
    // bare mount root. Land on an explicit React Router route so the request
    // reaches the authenticated chat application after the cookie is set.
    setResponseHeader(event, "Location", "/agent-native/home");
    return;
  } catch {
    throw createError({
      statusCode: 401,
      statusMessage: "Feedback Portal Agent session ticket is invalid or expired",
    });
  }
});
