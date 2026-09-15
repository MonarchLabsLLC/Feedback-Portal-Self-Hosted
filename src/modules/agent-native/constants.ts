export const FEEDBACK_AGENT_ACTIONS = [
  "query-feedback",
  "get-feedback-issue",
  "list-feedback-resources",
  "prepare-feedback-operation",
  "execute-feedback-operation",
] as const;

export type FeedbackAgentAction = (typeof FEEDBACK_AGENT_ACTIONS)[number];

export const FEEDBACK_AGENT_READ_ACTIONS = new Set<FeedbackAgentAction>([
  "query-feedback",
  "get-feedback-issue",
  "list-feedback-resources",
]);

export const FEEDBACK_AGENT_CONSEQUENTIAL_ACTIONS =
  new Set<FeedbackAgentAction>(["execute-feedback-operation"]);

export const FEEDBACK_AGENT_SESSION_COOKIE = "feedback_agent_session";
export const FEEDBACK_AGENT_MAX_SELECTION = 200;
export const FEEDBACK_AGENT_QUERY_SELECTION_TTL_MS = 60 * 60 * 1000;
export const FEEDBACK_AGENT_PROPOSAL_TTL_MS = 30 * 60 * 1000;
