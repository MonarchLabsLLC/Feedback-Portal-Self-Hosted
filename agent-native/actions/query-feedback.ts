import { defineAction } from "@agent-native/core/action";
import { callFeedbackPortalAction, requireFeedbackPortalToolContext } from "../server/lib/feedback-portal-bridge.js";
import { queryFeedbackSchema } from "../server/lib/feedback-portal-schemas.js";

export default defineAction({
  description: "Search feedback within the current tenant and return exact keyword/filter counts, breakdowns, source tickets, coverage, and an expiring exact selection for safe bulk follow-up.",
  schema: queryFeedbackSchema, http: false, toolCallable: false, readOnly: true, parallelSafe: true,
  authorize: requireFeedbackPortalToolContext,
  run: (args, ctx) => callFeedbackPortalAction("query-feedback", args, ctx),
});
