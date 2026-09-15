"use client";

import { useEffect } from "react";

export const FEEDBACK_AGENT_REFRESH_EVENT = "feedback-agent:data-refresh";

/** Refetch existing product data without remounting pages or discarding drafts. */
export function useFeedbackAgentRefresh(
  scope: string,
  refresh: () => unknown,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: Event) => {
      if ((event as CustomEvent)?.detail?.scope === scope) void refresh();
    };
    window.addEventListener(FEEDBACK_AGENT_REFRESH_EVENT, listener);
    return () =>
      window.removeEventListener(FEEDBACK_AGENT_REFRESH_EVENT, listener);
  }, [scope, refresh, enabled]);
}
