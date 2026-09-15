import { createAuthPlugin } from "@agent-native/core/server";
import { feedbackAuthPublicPaths } from "../lib/auth-public-paths.js";
import { getFeedbackPortalAgentSession } from "../lib/session-cookie.js";

export default createAuthPlugin({
  getSession: getFeedbackPortalAgentSession,
  publicPaths: [...feedbackAuthPublicPaths],
});
