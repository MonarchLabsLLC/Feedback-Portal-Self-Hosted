import { defineAction } from "@agent-native/core/action";
import { callFeedbackPortalAction, requireFeedbackPortalToolContext } from "../server/lib/feedback-portal-bridge.js";
import { getFeedbackIssueSchema } from "../server/lib/feedback-portal-schemas.js";

export default defineAction({
  description: "Read one tenant-scoped feedback issue with application, workflow state, assignment, votes, watchers, comments, internal notes, events, duplicates, and attachment metadata.",
  schema: getFeedbackIssueSchema, http: false, toolCallable: false, readOnly: true, parallelSafe: true,
  authorize: requireFeedbackPortalToolContext,
  run: (args, ctx) => callFeedbackPortalAction("get-feedback-issue", args, ctx),
});
