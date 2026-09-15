import { defineAction } from "@agent-native/core/action";
import { callFeedbackPortalAction, requireApprovedFeedbackPortalToolContext } from "../server/lib/feedback-portal-bridge.js";
import { executeFeedbackOperationSchema } from "../server/lib/feedback-portal-schemas.js";

export default defineAction({
  description: "Apply an immutable Feedback Portal proposal exactly once after durable human approval. Accepts only the proposal ID and proposal hash; stale targets are skipped.",
  schema: executeFeedbackOperationSchema, http: false, toolCallable: false, needsApproval: true,
  authorize: requireApprovedFeedbackPortalToolContext,
  run: (args, ctx) => callFeedbackPortalAction("execute-feedback-operation", args, ctx),
});
