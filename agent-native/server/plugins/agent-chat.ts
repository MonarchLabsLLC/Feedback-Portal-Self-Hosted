import {
  createAgentChatPlugin,
  loadActionsFromStaticRegistry,
} from "@agent-native/core/server";

import actionsRegistry from "../../.generated/actions-registry.js";
import { createFeedbackAgentEngine, registerFeedbackAgentEngine } from "../lib/feedback-agent-provider.js";
import { getFeedbackPortalAgentSession } from "../lib/session-cookie.js";

const INITIAL_TOOL_NAMES = [
  "query-feedback",
  "get-feedback-issue",
  "list-feedback-resources",
  "prepare-feedback-operation",
  "execute-feedback-operation",
];

// Core 0.146.5's interactive handler resolves the registered engine/environment
// independently of the plugin's engine option. Use both supported contracts.
registerFeedbackAgentEngine();
export default createAgentChatPlugin({
  appId: "feedback-portal-agent",
  actions: loadActionsFromStaticRegistry(actionsRegistry),
  initialToolNames: INITIAL_TOOL_NAMES,
  engine: createFeedbackAgentEngine(),
  // guard:allow-env-credential — deployment-owned non-secret model identifier
  model: process.env.FEEDBACK_AGENT_MODEL || "deepseek/deepseek-v4.1-flash-1214",
  leanPrompt: true,
  nativeActionsInDev: true,
  durableBackgroundRuns: false,
  extraContext: async (event) => {
    if (!await getFeedbackPortalAgentSession(event)) throw new Error("Feedback Agent session is unavailable or revoked");
    return "Product actions are bound to the currently validated staff session.";
  },
  frameworkTools: { preset: "minimal" },
  mcp: { enabled: false },
  a2aAgentDelegation: false,
  codeExecution: { production: "off" },
  systemPrompt: `You are the Feedback Portal Agent embedded beside the authenticated staff member's feedback workspace.

Use the five Feedback Portal actions as the only source of truth for product data and business changes. Never invent ticket counts, resources, or mutation results. Every action is scoped to the authenticated tenant and fresh staff permissions. Do not ask for or expose credentials.

For counts and cohort questions, use query-feedback with keyword mode and explain its exact search coverage. Search includes titles, descriptions, comments, and internal notes. Give the exactMatchedCount, application/status/type breakdowns, truncation disclosure, and clickable ticket links. Semantic/hybrid relatedCandidates are discovery candidates, not exhaustive counts; never add them to an exact keyword count. Use list-feedback-resources to resolve actual IDs and get-feedback-issue for details.

Every write must first call prepare-feedback-operation and display the returned immutable preview, proposed text, exact target count, side effects, expiry, proposalId, and proposalHash. Preparing changes nothing. Bulk work must reference the saved exact selection from this same conversation and actor; it is limited to 200 issues. If the cohort is larger, ask the user to narrow the query. Never reconstruct a cohort from a truncated result page.

Only execute-feedback-operation can mutate feedback. It requires a durable human approval prompt and accepts only the exact proposalId and proposalHash returned by preparation. Never claim a conversational yes is approval, never bypass the prompt, and never change proposed text after approval. Explain succeeded, skipped-stale, failed, and notification-warning results. Retries return the original execution and must not duplicate work. For a request to reply and change status, include the workflow patch with add_reply or bulk_reply so one immutable proposal applies both atomically per ticket.

Staff may search, report, assign, change workflow fields, comment, send helpdesk replies, add internal notes, and merge eligible duplicates. Editing titles/descriptions is admin-only. You cannot delete issues/comments, manipulate votes, manage users/apps/team, run code or deploy software. Use only validated host navigation and refresh commands. Portal scoped · All changes require approval.`,
});
