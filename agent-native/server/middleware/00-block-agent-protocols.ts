import { createError, defineEventHandler, getMethod, getRequestURL, setResponseHeader } from "h3";
import { assertFeedbackSidecarBrowserOrigin } from "../lib/browser-origin.js";

export default defineEventHandler(async (event) => {
  const pathname = getRequestURL(event).pathname;
  // guard:allow-env-credential — public frame origin, not a credential
  const hostOrigin = process.env.FEEDBACK_AGENT_HOST_ORIGIN || process.env.VITE_FEEDBACK_AGENT_HOST_ORIGIN;
  if (hostOrigin) setResponseHeader(event, "Content-Security-Policy", `frame-ancestors ${new URL(hostOrigin).origin}`);
  setResponseHeader(event, "X-Content-Type-Options", "nosniff");
  const pagePath = pathname.startsWith("/agent-native")
    ? pathname.slice("/agent-native".length) || "/"
    : pathname;
  const disabledPage = [
    "/agent",
    "/team",
    "/extensions",
    "/database",
    "/settings",
    "/observability",
    "/terminal",
  ].some((prefix) => pagePath === prefix || pagePath.startsWith(`${prefix}/`));
  const disabledFrameworkApi = [
    "/_agent-native/actions",
    "/_agent-native/org",
    "/_agent-native/integrations",
    "/_agent-native/extensions",
    "/_agent-native/secrets",
    "/_agent-native/env-vars",
    "/_agent-native/builder",
    "/_agent-native/connect",
    "/_agent-native/auth/logout",
    "/_agent-native/resources",
    "/_agent-native/sharing",
  ].some(
    (prefix) =>
      pathname.includes(prefix) &&
      (pathname.endsWith(prefix) || pathname.includes(`${prefix}/`)),
  );
  if (
    disabledPage ||
    disabledFrameworkApi ||
    (pathname.includes("/_agent-native/agent-chat/") && (pathname.includes("/shared") || pathname.endsWith("/share"))) ||
    pathname.endsWith("/.well-known/agent-card.json") ||
    pathname.includes("/_agent-native/a2a") ||
    pathname.includes("/_agent-native/mcp") ||
    pathname.includes("/_agent-native/agent-terminal-info") ||
    pathname.includes("/_agent-native/terminal") ||
    pathname.includes("/_agent-native/code-execution")
  ) {
    throw createError({ statusCode: 404, statusMessage: "Not found" });
  }
  if (pathname.includes("/_agent-native/") && !["GET", "HEAD", "OPTIONS"].includes(getMethod(event))) {
    assertFeedbackSidecarBrowserOrigin(event);
  }
  if (pathname.includes("/_agent-native/agent-chat") && getMethod(event) === "POST") {
    // H3 v2 Request bodies are single-use. Inspect a public Web Request clone
    // so Core's own authenticated chat handler remains the sole body reader.
    const text = await event.req.clone().text();
    const body = text ? JSON.parse(text) as Record<string, unknown> : {};
    if (body?.engine !== undefined && body.engine !== "feedback-portal-openrouter") throw createError({ statusCode: 400, statusMessage: "Provider selection belongs to portal AI Settings" });
  }
});
