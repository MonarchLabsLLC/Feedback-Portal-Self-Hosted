import {
  AgentChatSurface,
  markAgentChatHomeHandoff,
} from "@agent-native/core/client/agent-chat";
import { useEffect } from "react";
import { useT } from "@agent-native/core/client/i18n";
import { useSession } from "@agent-native/core/client/hooks";
import { useNavigate, useParams } from "react-router";

import { APP_TITLE } from "@/lib/app-config";
import { TAB_ID } from "@/lib/tab-id";
import { feedbackChatStorageKey } from "@/lib/chat-storage";

const SEO_TITLE = `${APP_TITLE} - Feedback operations assistant`;
const SEO_DESCRIPTION =
  "Search feedback, review source tickets, and approve staff operations in one durable conversation.";

export function meta() {
  return [
    { title: SEO_TITLE },
    {
      name: "description",
      content: SEO_DESCRIPTION,
    },
    { property: "og:title", content: SEO_TITLE },
    { property: "og:description", content: SEO_DESCRIPTION },
    { name: "twitter:card", content: "summary" },
    { name: "twitter:title", content: SEO_TITLE },
    { name: "twitter:description", content: SEO_DESCRIPTION },
  ];
}

function chatThreadPath(threadId: string | null) {
  return threadId ? `/chat/${encodeURIComponent(threadId)}` : "/home";
}

export default function ChatRoute() {
  const t = useT();
  const { session, isLoading, retry } = useSession();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const threadUrlSync = threadId
    ? {
        routeThreadId: threadId,
        getPath: chatThreadPath,
        navigate,
      }
    : undefined;

  useEffect(() => {
    function handleChatRunning(event: Event) {
      const detail = (event as CustomEvent).detail;
      if (detail?.isRunning === true) markAgentChatHomeHandoff("chat");
    }

    window.addEventListener("agentNative.chatRunning", handleChatRunning);
    return () =>
      window.removeEventListener("agentNative.chatRunning", handleChatRunning);
  }, []);

  if (!session)
    return (
      <div className="p-5 text-sm text-muted-foreground">
        {isLoading ? (
          "Validating your staff session…"
        ) : (
          <>
            <p>Staff session unavailable. Reopen Agent from the portal.</p>
            <button className="mt-3 underline" onClick={retry}>
              Try again
            </button>
          </>
        )}
      </div>
    );
  const storageKey = feedbackChatStorageKey(session);
  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <AgentChatSurface
        mode="page"
        chatViewTransition
        className="feedback-agent-surface h-full"
        defaultMode="chat"
        key={storageKey}
        storageKey={storageKey}
        threadUrlSync={threadUrlSync}
        browserTabId={TAB_ID}
        scope={null}
        showHeader={false}
        showTabBar={false}
        showPageNewChatButton
        chatOnly
        allowSettingsMode={false}
        codeAccess={{ enabled: false }}
        plusMenuMode="upload-only"
        providerStatusChecksEnabled={false}
        planModeDisabled
        planModeDisabledReason="Every Feedback Portal change requires an immutable preview and durable approval."
        composerAreaClassName="feedback-agent-composer"
        composerToolbarSlot={<span className="truncate text-[10px] text-muted-foreground">{t("chat.configuredModel")}</span>}
        dynamicSuggestions={false}
        suggestions={[
          "Do we have feature requests for dark mode across any applications?",
          "Which unassigned bugs have the most votes?",
          "Prepare a reply to those tickets and mark them planned",
        ]}
        emptyStateText="Ask about feedback, tickets, reports, or approval-gated staff operations."
        emptyStateDisplay="hidden"
        centerComposerWhenEmpty
        composerLayoutVariant="hero"
        composerPlaceholder="Ask Feedback Portal Agent…"
        composerSlot={
          <div className="mx-auto mb-5 max-w-xl px-4 text-center">
            <h1 className="text-2xl font-semibold tracking-normal text-foreground sm:text-3xl">
              What should we handle?
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Find feedback across your applications, inspect source tickets, or
              prepare staff operations for your approval.
            </p>
          </div>
        }
      />
    </div>
  );
}
