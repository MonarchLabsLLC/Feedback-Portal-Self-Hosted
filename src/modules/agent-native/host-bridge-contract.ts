export const FEEDBACK_HOST_BRIDGE_VERSION = "0.1.0";
export const FEEDBACK_HOST_MESSAGES = {
  ready: "agentNative.host.ready",
  init: "agentNative.host.init",
  getContext: "agentNative.host.getContext",
  context: "agentNative.host.context",
  listActions: "agentNative.host.listActions",
  actions: "agentNative.host.actions",
  command: "agentNative.host.command",
  commandResult: "agentNative.host.commandResult",
} as const;
export const FEEDBACK_REFRESH_SCOPES = new Set([
  "issues",
  "issue",
  "apps",
  "changelog",
  "notifications",
]);
const ALLOWED_ROUTE_PATTERNS = [
  /^\/$/,
  /^\/issues(?:\/new|\/[A-Za-z0-9_-]+)?$/,
  /^\/admin(?:\/issues|\/apps|\/team)?$/,
  /^\/changelog$/,
  /^\/settings$/,
  /^\/user-guide$/,
];

export type FeedbackHostResource = { type: "issue"; id: string };
export type FeedbackHostContext = {
  url: string;
  title: string;
  route: { pathname: string; search: string };
  resource?: FeedbackHostResource;
  capabilities: { commands: string[]; refresh: true };
  data: {
    theme: string;
    viewMode: "admin" | "staff";
    filters: Record<string, string>;
  };
  session: { id: string; connectedAt: string; url: string };
};
export type TrustedAgentMessage =
  | { type: typeof FEEDBACK_HOST_MESSAGES.ready; requestId: string }
  | { type: typeof FEEDBACK_HOST_MESSAGES.getContext; requestId: string }
  | { type: typeof FEEDBACK_HOST_MESSAGES.listActions; requestId: string }
  | {
      type: typeof FEEDBACK_HOST_MESSAGES.command;
      requestId: string;
      command: "navigate";
      payload: { path: string };
    }
  | {
      type: typeof FEEDBACK_HOST_MESSAGES.command;
      requestId: string;
      command: "refreshData" | "refresh-data";
      payload: { scope: string };
    };

export function isAllowedFeedbackNavigationPath(
  value: unknown,
): value is string {
  if (
    typeof value !== "string" ||
    value.length > 2_000 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\x00-\x1f]/.test(value)
  )
    return false;
  const url = new URL(value, "https://feedback.invalid");
  return (
    url.origin === "https://feedback.invalid" &&
    ALLOWED_ROUTE_PATTERNS.some((pattern) => pattern.test(url.pathname))
  );
}

export function parseTrustedAgentMessage(input: {
  origin: string;
  source: unknown;
  expectedOrigin: string | null;
  expectedSource: unknown;
  data: unknown;
}): TrustedAgentMessage | null {
  if (
    !input.expectedOrigin ||
    !input.expectedSource ||
    input.origin !== input.expectedOrigin ||
    input.source !== input.expectedSource ||
    !isRecord(input.data)
  )
    return null;
  const requestId = input.data.requestId;
  if (
    typeof requestId !== "string" ||
    requestId.length < 1 ||
    requestId.length > 200
  )
    return null;
  if (input.data.type === FEEDBACK_HOST_MESSAGES.ready)
    return input.data.version === FEEDBACK_HOST_BRIDGE_VERSION
      ? { type: FEEDBACK_HOST_MESSAGES.ready, requestId }
      : null;
  if (input.data.type === FEEDBACK_HOST_MESSAGES.getContext)
    return { type: FEEDBACK_HOST_MESSAGES.getContext, requestId };
  if (input.data.type === FEEDBACK_HOST_MESSAGES.listActions)
    return { type: FEEDBACK_HOST_MESSAGES.listActions, requestId };
  if (
    input.data.type !== FEEDBACK_HOST_MESSAGES.command ||
    typeof input.data.command !== "string" ||
    !isRecord(input.data.payload)
  )
    return null;
  if (
    input.data.command === "navigate" &&
    Object.keys(input.data.payload).every((key) => key === "path") &&
    isAllowedFeedbackNavigationPath(input.data.payload.path)
  ) {
    return {
      type: FEEDBACK_HOST_MESSAGES.command,
      requestId,
      command: "navigate",
      payload: { path: input.data.payload.path },
    };
  }
  if (
    (input.data.command === "refreshData" ||
      input.data.command === "refresh-data") &&
    Object.keys(input.data.payload).every((key) => key === "scope") &&
    typeof input.data.payload.scope === "string" &&
    FEEDBACK_REFRESH_SCOPES.has(input.data.payload.scope)
  ) {
    return {
      type: FEEDBACK_HOST_MESSAGES.command,
      requestId,
      command: input.data.command,
      payload: { scope: input.data.payload.scope },
    };
  }
  return null;
}

export function selectedFeedbackResource(
  pathname: string,
): FeedbackHostResource | undefined {
  const match = pathname.match(/^\/issues\/([A-Za-z0-9_-]+)$/);
  return match?.[1] && match[1] !== "new"
    ? { type: "issue", id: decodeURIComponent(match[1]) }
    : undefined;
}

export function buildFeedbackHostContext(input: {
  origin: string;
  pathname: string;
  search: string;
  title: string;
  theme: string;
  viewMode: "admin" | "staff";
  session: { id: string; connectedAt: string };
}): FeedbackHostContext {
  const filters = Object.fromEntries(
    [...new URLSearchParams(input.search).entries()]
      .filter(([key]) =>
        [
          "appId",
          "app",
          "type",
          "status",
          "classification",
          "assignedTo",
          "isReviewed",
          "isHidden",
          "isLocked",
          "sort",
          "search",
          "q",
        ].includes(key),
      )
      .slice(0, 20)
      .map(([key, value]) => [key, value.slice(0, 200)]),
  );
  const serialized = new URLSearchParams(filters).toString();
  const fullSearch = serialized ? `?${serialized}` : "";
  const pathname = input.pathname.slice(0, 500);
  const url = `${input.origin}${pathname}${fullSearch}`;
  const resource = selectedFeedbackResource(pathname);
  return {
    url,
    title: input.title.slice(0, 200),
    route: { pathname, search: fullSearch },
    ...(resource ? { resource } : {}),
    capabilities: { commands: ["navigate", "refreshData"], refresh: true },
    data: { theme: input.theme, viewMode: input.viewMode, filters },
    session: { ...input.session, url },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
