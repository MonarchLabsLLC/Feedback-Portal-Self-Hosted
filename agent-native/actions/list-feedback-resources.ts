import { defineAction } from "@agent-native/core/action";
import { callFeedbackPortalAction, requireFeedbackPortalToolContext } from "../server/lib/feedback-portal-bridge.js";
import { listFeedbackResourcesSchema } from "../server/lib/feedback-portal-schemas.js";

export default defineAction({
  description: "List real application and assignee IDs plus supported feedback types, statuses, classifications, operations, limits, and prohibited capabilities for the current tenant.",
  schema: listFeedbackResourcesSchema, http: false, toolCallable: false, readOnly: true, parallelSafe: true,
  authorize: requireFeedbackPortalToolContext,
  run: (args, ctx) => callFeedbackPortalAction("list-feedback-resources", args, ctx),
});
