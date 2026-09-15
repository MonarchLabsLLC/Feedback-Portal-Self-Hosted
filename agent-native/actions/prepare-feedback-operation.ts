import { defineAction } from "@agent-native/core/action";
import { callFeedbackPortalAction, requireFeedbackPortalToolContext } from "../server/lib/feedback-portal-bridge.js";
import { prepareFeedbackOperationSchema } from "../server/lib/feedback-portal-schemas.js";

export default defineAction({
  description: "Prepare an immutable, expiring preview for a feedback write. This action changes nothing and returns the proposal ID and SHA-256 hash required for approval.",
  schema: prepareFeedbackOperationSchema, http: false, toolCallable: false,
  authorize: requireFeedbackPortalToolContext,
  run: (args, ctx) => callFeedbackPortalAction("prepare-feedback-operation", args, ctx),
});
