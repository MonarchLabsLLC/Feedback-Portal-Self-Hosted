"use client";

import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageSquareText,
  PanelRightClose,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { FEEDBACK_AGENT_REFRESH_EVENT } from "@/hooks/use-feedback-agent-refresh";
import { useViewMode } from "@/components/providers/view-mode-provider";
import {
  buildFeedbackHostContext,
  FEEDBACK_HOST_BRIDGE_VERSION,
  FEEDBACK_HOST_MESSAGES,
  parseTrustedAgentMessage,
} from "@/modules/agent-native/host-bridge-contract";
import {
  initialAgentPanelRuntime,
  settledAgentLaunchUrl,
  type AgentPanelRuntime,
} from "@/modules/agent-native/panel-state";

type AgentContextState = {
  available: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
};
const AgentContext = createContext<AgentContextState | null>(null);

export function useFeedbackAgent() {
  const value = useContext(AgentContext);
  if (!value)
    throw new Error(
      "useFeedbackAgent must be used inside FeedbackAgentProvider",
    );
  return value;
}

export function FeedbackAgentButton() {
  const agent = useFeedbackAgent();
  if (!agent.available) return null;
  return (
    <Button
      type="button"
      variant={agent.open ? "secondary" : "outline"}
      aria-expanded={agent.open}
      aria-label={`${agent.open ? "Close" : "Open"} Feedback Agent`}
      onClick={() => agent.setOpen(!agent.open)}
      className="h-9 w-9 px-0 sm:w-auto sm:px-3"
    >
      <MessageSquareText className="h-4 w-4" />
      <span className="hidden sm:inline">Agent</span>
    </Button>
  );
}

export function FeedbackAgentProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  return (
    <FeedbackAgentProviderContent
      key={`${user?.tenantId ?? "anonymous"}:${user?.id ?? "anonymous"}:${user?.role ?? "user"}`}
    >
      {children}
    </FeedbackAgentProviderContent>
  );
}

function FeedbackAgentProviderContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme } = useTheme();
  const { viewMode } = useViewMode();
  const [runtime, setRuntime] = useState<AgentPanelRuntime>(() =>
    initialAgentPanelRuntime(user?.tenantId),
  );
  const staff = user && ["support", "admin", "superadmin"].includes(user.role);
  const access = useQuery({
    queryKey: ["feedback-agent-access", user?.tenantId, user?.id, user?.role],
    enabled: Boolean(staff),
    retry: false,
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/agent-native/status", {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      const payload = await response.json();
      const generation = payload?.data?.accessGeneration;
      return {
        available:
          response.ok &&
          payload?.data?.enabled === true &&
          Number.isInteger(generation),
        generation: Number.isInteger(generation)
          ? (generation as number)
          : null,
      };
    },
  });
  const accessGeneration = access.data?.generation ?? null;
  const available = Boolean(
    staff && access.data?.available && runtime.tenantId === user?.tenantId,
  );

  useEffect(() => {
    if (
      !available ||
      !runtime.open ||
      runtime.launchUrl ||
      accessGeneration === null
    )
      return;
    const controller = new AbortController();
    void fetch("/api/agent-native/session-tickets", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedGeneration: accessGeneration }),
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || typeof payload?.data?.launchUrl !== "string")
          throw new Error(
            payload?.error?.message || "Unable to open Feedback Agent",
          );
        setRuntime((current) => ({
          ...current,
          launchUrl: payload.data.launchUrl,
          error: null,
        }));
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setRuntime((current) => ({
            ...current,
            error:
              error instanceof Error
                ? error.message
                : "Unable to open Feedback Agent",
          }));
      });
    return () => controller.abort();
  }, [
    available,
    accessGeneration,
    runtime.attempt,
    runtime.launchUrl,
    runtime.open,
  ]);

  const retry = useCallback(() => {
    setRuntime((current) => ({
      ...current,
      launchUrl: null,
      error: null,
      attempt: current.attempt + 1,
    }));
    void access.refetch();
  }, [access]);
  const setOpen = useCallback(
    (open: boolean) => setRuntime((current) => ({ ...current, open })),
    [],
  );
  const refreshData = useCallback(
    (scope: string) => {
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] === scope,
      });
      window.dispatchEvent(
        new CustomEvent(FEEDBACK_AGENT_REFRESH_EVENT, { detail: { scope } }),
      );
      router.refresh();
    },
    [queryClient, router],
  );
  return (
    <AgentContext.Provider value={{ available, open: runtime.open, setOpen }}>
      <div
        className="min-h-screen lg:grid"
        style={{
          gridTemplateColumns:
            available && runtime.open
              ? "minmax(0, 1fr) 420px"
              : "minmax(0, 1fr)",
        }}
      >
        <div className="min-w-0">{children}</div>
        {available && (
          <Suspense fallback={null}>
            <FeedbackAgentDock
              open={runtime.open}
              setOpen={setOpen}
              launchUrl={runtime.launchUrl}
              error={runtime.error}
              retry={retry}
              pathname={pathname}
              theme={resolvedTheme ?? "system"}
              viewMode={viewMode === "admin" ? "admin" : "staff"}
              onReady={() =>
                setRuntime((current) => {
                  if (!current.launchUrl) return current;
                  const launchUrl = settledAgentLaunchUrl(
                    current.launchUrl,
                    window.location.origin,
                  );
                  return launchUrl === current.launchUrl
                    ? current
                    : { ...current, launchUrl };
                })
              }
              onNavigate={(path) => router.push(path)}
              onRefresh={refreshData}
            />
          </Suspense>
        )}
      </div>
    </AgentContext.Provider>
  );
}

type Proposal = {
  id: string;
  status: string;
  proposalHash: string;
  expiresAt: string;
  createdAt: string;
  preview: {
    summary?: string;
    targetCount?: number;
    exactIssueIds?: string[];
    dependencies?: unknown;
    proposedChanges?: unknown;
    anticipatedEffects?: unknown;
  };
  execution?: { result: unknown } | null;
};

function ApprovalHistory({ onChat }: { onChat: () => void }) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/agent-native/proposals", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok)
          throw new Error(
            payload?.error?.message || "Unable to load proposals",
          );
        setProposals(payload.data);
        setError(null);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : "Unable to load proposals",
          );
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 10_000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, []);
  return (
    <div className="h-full overflow-y-auto p-4">
      <p className="mb-4 text-xs leading-5 text-muted-foreground">
        Review immutable previews here. Approve or deny the exact execution
        prompt in Chat; a typed “yes” does not authorize a change.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!proposals.length && !error && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No prepared operations yet.
        </p>
      )}
      <div className="space-y-3">
        {proposals.map((proposal) => (
          <article key={proposal.id} className="rounded-lg border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-medium">
                {proposal.preview.summary ?? "Feedback operation"}
              </h3>
              <span className="rounded bg-muted px-2 py-0.5 text-[10px]">
                {new Date(proposal.expiresAt) < new Date() &&
                proposal.status === "pending"
                  ? "expired"
                  : proposal.status}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {proposal.preview.targetCount ?? 0} targets · Expires{" "}
              {new Date(proposal.expiresAt).toLocaleTimeString()}
            </p>
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-primary">
                Exact proposed changes and effects
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2">
                {JSON.stringify(
                  {
                    exactIssueIds: proposal.preview.exactIssueIds,
                    dependencies: proposal.preview.dependencies,
                    changes: proposal.preview.proposedChanges,
                    effects: proposal.preview.anticipatedEffects,
                  },
                  null,
                  2,
                )}
              </pre>
              <p className="mt-2 break-all font-mono text-[10px]">
                SHA-256: {proposal.proposalHash}
              </p>
            </details>
            {proposal.execution?.result != null && (
              <details className="mt-2 text-xs">
                <summary className="cursor-pointer text-primary">
                  Execution result
                </summary>
                <pre className="mt-2 whitespace-pre-wrap break-words rounded bg-muted p-2">
                  {JSON.stringify(proposal.execution.result, null, 2)}
                </pre>
              </details>
            )}
            {proposal.status === "pending" &&
              new Date(proposal.expiresAt) > new Date() && (
                <Button
                  className="mt-3"
                  size="sm"
                  variant="outline"
                  onClick={onChat}
                >
                  Review approval in Chat
                </Button>
              )}
          </article>
        ))}
      </div>
    </div>
  );
}

function FeedbackAgentDock(props: {
  open: boolean;
  setOpen: (open: boolean) => void;
  launchUrl: string | null;
  error: string | null;
  retry: () => void;
  pathname: string;
  theme: string;
  viewMode: "admin" | "staff";
  onReady: () => void;
  onNavigate: (path: string) => void;
  onRefresh: (scope: string) => void;
}) {
  const search = useSearchParams().toString();
  const [desktop, setDesktop] = useState(false);
  const [tab, setTab] = useState("chat");
  const [frameError, setFrameError] = useState<{
    url: string;
    message: string;
  } | null>(null);
  const iframe = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const componentId = useId();
  const session = useRef({
    id: `feedback-${componentId.replace(/[^a-zA-Z0-9_-]/g, "")}`,
    connectedAt: new Date().toISOString(),
  });
  const agentOrigin = props.launchUrl
    ? new URL(
        props.launchUrl,
        typeof window === "undefined"
          ? "http://localhost"
          : window.location.origin,
      ).origin
    : null;
  const context = useCallback(
    () =>
      buildFeedbackHostContext({
        origin: window.location.origin,
        pathname: props.pathname,
        search,
        title: document.title,
        theme: props.theme,
        viewMode: props.viewMode,
        session: session.current,
      }),
    [props.pathname, props.theme, props.viewMode, search],
  );
  const post = useCallback(
    (message: Record<string, unknown>) => {
      if (agentOrigin && iframe.current?.contentWindow)
        iframe.current.contentWindow.postMessage(message, agentOrigin);
    },
    [agentOrigin],
  );
  const sendInit = useCallback(
    (requestId?: string) =>
      post({
        type: FEEDBACK_HOST_MESSAGES.init,
        version: FEEDBACK_HOST_BRIDGE_VERSION,
        requestId,
        context: context(),
        session: context().session,
        actions: [],
      }),
    [context, post],
  );
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!props.open || !props.launchUrl) return;
    ready.current = false;
    const timeout = window.setTimeout(() => {
      if (!ready.current)
        setFrameError({
          url: props.launchUrl!,
          message:
            "The sidecar is unavailable. No agent action was authorized. Check its configuration and try again.",
        });
    }, 20_000);
    return () => window.clearTimeout(timeout);
  }, [props.launchUrl, props.open]);
  useEffect(() => {
    if (!props.open) return;
    const receive = (event: MessageEvent) => {
      const message = parseTrustedAgentMessage({
        origin: event.origin,
        source: event.source,
        expectedOrigin: agentOrigin,
        expectedSource: iframe.current?.contentWindow,
        data: event.data,
      });
      if (!message) return;
      if (message.type === FEEDBACK_HOST_MESSAGES.ready) {
        ready.current = true;
        setFrameError(null);
        sendInit(message.requestId);
        props.onReady();
      } else if (message.type === FEEDBACK_HOST_MESSAGES.getContext)
        post({
          type: FEEDBACK_HOST_MESSAGES.context,
          requestId: message.requestId,
          ok: true,
          context: context(),
        });
      else if (message.type === FEEDBACK_HOST_MESSAGES.listActions)
        post({
          type: FEEDBACK_HOST_MESSAGES.actions,
          requestId: message.requestId,
          ok: true,
          actions: [],
        });
      else {
        if (message.command === "navigate")
          props.onNavigate(message.payload.path);
        else props.onRefresh(message.payload.scope);
        post({
          type: FEEDBACK_HOST_MESSAGES.commandResult,
          requestId: message.requestId,
          ok: true,
          result: { completed: true },
        });
      }
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [agentOrigin, context, post, props, sendInit]);
  useEffect(() => {
    if (props.open && props.launchUrl) sendInit();
  }, [props.open, props.launchUrl, sendInit]);
  const error =
    props.error ??
    (frameError?.url === props.launchUrl ? frameError?.message : null);
  const content = (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <MessageSquareText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold">Feedback Agent</h2>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Portal scoped · All changes require approval.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close Feedback Agent"
          onClick={() => props.setOpen(false)}
        >
          <PanelRightClose className="h-4 w-4" />
        </Button>
      </div>
      <Tabs
        value={tab}
        onValueChange={setTab}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <TabsList className="mx-4 my-3 grid shrink-0 grid-cols-2">
          <TabsTrigger value="chat">
            <MessageSquareText className="mr-1.5 h-4 w-4" />
            Chat
          </TabsTrigger>
          <TabsTrigger value="approvals">
            <ShieldCheck className="mr-1.5 h-4 w-4" />
            Approvals
          </TabsTrigger>
        </TabsList>
        <TabsContent
          value="chat"
          forceMount
          className="relative mt-0 min-h-0 flex-1 data-[state=inactive]:hidden"
        >
          {error ? (
            <div className="p-6 text-center">
              <p role="alert" className="text-sm">
                {error}
              </p>
              <Button className="mt-4" variant="outline" onClick={props.retry}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Try again
              </Button>
            </div>
          ) : props.launchUrl ? (
            <iframe
              ref={iframe}
              src={props.launchUrl}
              title="Feedback Agent chat"
              className="h-full w-full border-0 bg-background"
              referrerPolicy="strict-origin"
              allow="clipboard-write"
              onLoad={() => sendInit()}
            />
          ) : (
            <div className="p-8 text-center text-sm text-muted-foreground">
              Opening a secure staff session…
            </div>
          )}
        </TabsContent>
        <TabsContent
          value="approvals"
          className="mt-0 min-h-0 flex-1 overflow-hidden"
        >
          <ApprovalHistory onChat={() => setTab("chat")} />
        </TabsContent>
      </Tabs>
    </>
  );
  if (desktop)
    return props.open ? (
      <aside className="sticky top-0 hidden h-dvh min-w-0 flex-col overflow-hidden border-l bg-background lg:flex">
        {content}
      </aside>
    ) : null;
  return (
    <Sheet open={props.open} onOpenChange={props.setOpen}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="h-dvh w-full gap-0 overflow-hidden p-0 sm:max-w-[480px]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Feedback Agent</SheetTitle>
          <SheetDescription>
            Portal-scoped chat and approval-gated staff operations.
          </SheetDescription>
        </SheetHeader>
        {content}
      </SheetContent>
    </Sheet>
  );
}
