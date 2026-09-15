import {
  announceAgentNativeFrameReady,
  onAgentNativeHostInit,
  sendAgentNativeHostCommand,
  startAgentNativeBrowserSessionBridge,
  type AgentNativeBrowserSessionBridge,
  type AgentNativeHostContext,
} from "@agent-native/core/client/host";
import { useTheme } from "next-themes";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { feedbackPortalTicketPath } from "./ticket-navigation";

const HOST_BRIDGE_VERSION = "0.1.0";
const RESOURCE_TYPES = new Set(["issue"]);

type FeedbackPortalHostContext = AgentNativeHostContext & {
  route: { pathname: string; search: string };
  data: {
    theme: "light" | "dark" | "system";
    viewMode: "admin" | "staff";
    filters: Record<string, string>;
  };
};

const HostContext = createContext<FeedbackPortalHostContext | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseContext(value: unknown): FeedbackPortalHostContext | null {
  if (!isRecord(value) || !isRecord(value.route) || !isRecord(value.data)) {
    return null;
  }
  const pathname = value.route.pathname;
  const search = value.route.search;
  const theme = value.data.theme;
  if (
    typeof value.url !== "string" ||
    typeof pathname !== "string" ||
    !pathname.startsWith("/") ||
    typeof search !== "string" ||
    !["light", "dark", "system"].includes(String(theme))
  ) {
    return null;
  }
  if (value.resource !== undefined) {
    if (
      !isRecord(value.resource) ||
      typeof value.resource.type !== "string" ||
      !RESOURCE_TYPES.has(value.resource.type) ||
      typeof value.resource.id !== "string" ||
      !value.resource.id
    ) {
      return null;
    }
  }
  return value as FeedbackPortalHostContext;
}

function configuredHostOrigin(): string | null {
  const configured = import.meta.env.VITE_FEEDBACK_AGENT_HOST_ORIGIN;
  if (!configured) return null;
  try {
    return new URL(configured).origin;
  } catch {
    return null;
  }
}

export function FeedbackPortalHostBridgeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [context, setContext] = useState<FeedbackPortalHostContext | null>(
    null,
  );
  const contextRef = useRef<FeedbackPortalHostContext | null>(null);
  const bridgeRef = useRef<AgentNativeBrowserSessionBridge | null>(null);
  const { setTheme } = useTheme();

  useEffect(() => {
    if (window.parent === window) return;
    const hostOrigin = configuredHostOrigin();
    if (!hostOrigin) return;
    const targetWindow = window.parent;
    const openSourceTicket = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      const href = anchor?.getAttribute("href");
      const path = href ? feedbackPortalTicketPath(href, hostOrigin) : null;
      if (!path) return;
      event.preventDefault();
      void sendAgentNativeHostCommand(
        "navigate",
        { path },
        { hostOrigin, targetWindow },
      );
    };
    const refreshAfterTurn = (event: Event) => {
      if ((event as CustomEvent)?.detail?.isRunning !== false) return;
      for (const scope of ["issues", "issue", "notifications", "changelog"]) {
        void sendAgentNativeHostCommand(
          "refreshData",
          { scope },
          { hostOrigin, targetWindow },
        );
      }
    };
    document.addEventListener("click", openSourceTicket, true);
    window.addEventListener("agentNative.chatRunning", refreshAfterTurn);
    const stopInit = onAgentNativeHostInit(
      (init) => {
        if (init.version !== HOST_BRIDGE_VERSION) return;
        const next = parseContext(init.context);
        if (!next) return;
        contextRef.current = next;
        setContext(next);
        if (next.data.theme === "light" || next.data.theme === "dark") {
          setTheme(next.data.theme);
        }
      },
      { hostOrigin, targetWindow },
    );
    announceAgentNativeFrameReady({ hostOrigin, targetWindow });
    return () => {
      stopInit();
      document.removeEventListener("click", openSourceTicket, true);
      window.removeEventListener("agentNative.chatRunning", refreshAfterTurn);
    };
  }, [setTheme]);

  useEffect(() => {
    if (!context || bridgeRef.current || window.parent === window) return;
    const hostOrigin = configuredHostOrigin();
    if (!hostOrigin) return;
    const targetWindow = window.parent;
    bridgeRef.current = startAgentNativeBrowserSessionBridge({
      sessionId: context.session?.id,
      label: "Feedback Portal workspace",
      getContext: () => contextRef.current ?? {},
      commands: {
        navigate: ({ payload }) =>
          sendAgentNativeHostCommand("navigate", payload, {
            hostOrigin,
            targetWindow,
          }),
        refreshData: ({ payload }) =>
          sendAgentNativeHostCommand("refreshData", payload, {
            hostOrigin,
            targetWindow,
          }),
        "refresh-data": ({ payload }) =>
          sendAgentNativeHostCommand("refresh-data", payload, {
            hostOrigin,
            targetWindow,
          }),
      },
    });
    return () => {
      bridgeRef.current?.stop();
      bridgeRef.current = null;
    };
  }, [context]);

  return (
    <HostContext.Provider value={context}>{children}</HostContext.Provider>
  );
}

export function useFeedbackPortalHostContext() {
  return useContext(HostContext);
}
