"use client";

import { useEffect, useState } from "react";
import { IssueCard } from "./issue-card";
import { IssueCardGrid } from "./issue-card-grid";
import { UserKanbanBoard } from "./kanban";
import { KanbanBoard } from "@/components/admin/kanban";
import { useKanbanState } from "@/hooks/use-kanban-state";
import { useViewMode } from "@/components/providers/view-mode-provider";
import { useAuth } from "@/hooks/useAuth";
import { APP_ICON_MAP } from "@/components/app-picker";
import { Layers } from "lucide-react";
import type { IssueWithDetails } from "@/types";

// Translate lifecycle tab + showShipped toggle into API status/excludeStatus params
function getLifecycleStatusParams(
  lifecycle: string,
  showShipped: boolean,
  isAdmin: boolean
): { status?: string; excludeStatus?: string } {
  const ACTIVE_STATUSES = "open,investigating,planned,in_progress,back_burner";
  const COMPLETED_STATUSES = "shipped,wont_fix";

  if (isAdmin) {
    switch (lifecycle) {
      case "triage":
        return showShipped
          ? { status: `open,${COMPLETED_STATUSES}` }
          : { status: "open" };
      case "pipeline":
        return showShipped
          ? { status: `investigating,planned,in_progress,back_burner,${COMPLETED_STATUSES}` }
          : { status: "investigating,planned,in_progress,back_burner" };
      case "all":
        return showShipped ? {} : { excludeStatus: COMPLETED_STATUSES };
      default:
        return showShipped ? {} : { excludeStatus: COMPLETED_STATUSES };
    }
  }

  // User views
  switch (lifecycle) {
    case "completed":
      return { status: COMPLETED_STATUSES };
    case "active":
    default:
      return showShipped ? {} : { status: ACTIVE_STATUSES };
  }
}

interface IssuesListProps {
  searchParams: { [key: string]: string | string[] | undefined };
}

export function IssuesList({ searchParams }: IssuesListProps) {
  const [issues, setIssues] = useState<IssueWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { isAdminView } = useViewMode();
  const { user } = useAuth();

  const hasAdminRole =
    user?.role === "admin" ||
    user?.role === "superadmin" ||
    user?.role === "support";
  const isAdmin = hasAdminRole && isAdminView;

  const view = (searchParams.view as string) || "list";
  const sort = (searchParams.sort as string) || "upvotes";
  const isKanban = view === "kanban";

  // Kanban state — only active when kanban view is selected
  const kanban = useKanbanState({
    typeFilter: (searchParams.type as string) || "all",
    appFilter: (searchParams.appId as string) || "all",
    assignedToFilter: (searchParams.assignedTo as string) || "all",
    sort,
    showHidden: isKanban && isAdminView,
    dateFrom: searchParams.dateFrom as string | undefined,
    dateTo: searchParams.dateTo as string | undefined,
    dateField: searchParams.dateField as string | undefined,
    search: searchParams.search as string | undefined,
    reviewed: searchParams.reviewed as string | undefined,
    enabled: isKanban,
  });

  useEffect(() => {
    // Skip fetching the flat list when in kanban view
    if (isKanban) {
      setLoading(false);
      return;
    }

    async function fetchIssues() {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (searchParams.search) params.set("search", String(searchParams.search));
        if (searchParams.appId) params.set("appId", String(searchParams.appId));
        if (searchParams.type) params.set("type", String(searchParams.type));
        if (searchParams.sort) params.set("sort", String(searchParams.sort));
        if (searchParams.reviewed) params.set("reviewed", String(searchParams.reviewed));
        if (searchParams.dateFrom) params.set("dateFrom", String(searchParams.dateFrom));
        if (searchParams.dateTo) params.set("dateTo", String(searchParams.dateTo));
        if (searchParams.dateField) params.set("dateField", String(searchParams.dateField));

        // Translate lifecycle tab into status/excludeStatus API params
        const defaultLifecycle = isAdmin ? "triage" : "active";
        const lifecycle = (searchParams.lifecycle as string) || defaultLifecycle;
        const showShipped = searchParams.showShipped === "true";
        const statusParams = getLifecycleStatusParams(lifecycle, showShipped, isAdmin);
        if (statusParams.status) params.set("status", statusParams.status);
        if (statusParams.excludeStatus) params.set("excludeStatus", statusParams.excludeStatus);

        // My Tickets filter
        if (searchParams.myTickets === "true") params.set("myTickets", "true");

        // Assigned To filter
        if (searchParams.assignedTo) {
          const assignedTo = String(searchParams.assignedTo);
          if (assignedTo.startsWith("me:")) {
            // "me:memberId" → send the actual member ID
            params.set("assignedTo", assignedTo.slice(3));
          } else if (assignedTo !== "all") {
            params.set("assignedTo", assignedTo);
          }
        }

        const res = await fetch(`/api/issues?${params.toString()}`);
        const data = await res.json();

        if (!data.success) {
          throw new Error(data.error || "Failed to fetch issues");
        }

        setIssues(data.data.issues);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch issues");
      } finally {
        setLoading(false);
      }
    }

    fetchIssues();
  }, [searchParams, isKanban, isAdmin]);

  // Kanban vote handler (for user kanban cards)
  const handleKanbanVote = async (issueId: string, hasVoted: boolean) => {
    try {
      const res = await fetch(`/api/issues/${issueId}/vote`, {
        method: hasVoted ? "DELETE" : "POST",
      });
      const data = await res.json();
      if (data.success) {
        // Refetch the kanban to update vote counts
        kanban.refetch();
      }
    } catch (err) {
      console.error("Failed to vote:", err);
    }
  };

  const handleAssignmentChange = (issueId: string, assignedTo: { id: string; name: string } | null) => {
    setIssues((prev) =>
      prev.map((issue) =>
        issue.id === issueId
          ? { ...issue, assignedTo, assignedToMemberId: assignedTo?.id || null }
          : issue
      )
    );
  };

  const handleVote = async (issueId: string, hasVoted: boolean) => {
    try {
      const res = await fetch(`/api/issues/${issueId}/vote`, {
        method: hasVoted ? "DELETE" : "POST",
      });
      const data = await res.json();

      if (data.success) {
        setIssues((prev) =>
          prev.map((issue) =>
            issue.id === issueId
              ? {
                  ...issue,
                  votesCount: data.data.votesCount,
                  hasVoted: data.data.hasVoted,
                }
              : issue
          )
        );
      }
    } catch (err) {
      console.error("Failed to vote:", err);
    }
  };

  // Kanban view - full width, breaks out of container constraints
  if (isKanban) {
    if (isAdminView) {
      return (
        <div className="relative w-screen left-[calc(-50vw+50%)] px-4 sm:px-6 lg:px-8">
          <KanbanBoard
            issuesByStatus={kanban.issuesByStatus}
            hasMoreByStatus={kanban.hasMoreByStatus}
            loadingByStatus={kanban.loadingByStatus}
            onStatusChange={kanban.changeStatus}
            onLoadMore={kanban.loadMore}
          />
        </div>
      );
    }

    return (
      <div className="relative w-screen left-[calc(-50vw+50%)] px-4 sm:px-6 lg:px-8">
        <UserKanbanBoard
          issuesByStatus={kanban.issuesByStatus}
          hasMoreByStatus={kanban.hasMoreByStatus}
          loadingByStatus={kanban.loadingByStatus}
          onLoadMore={kanban.loadMore}
          onVote={handleKanbanVote}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        Loading issues...
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-8 text-destructive">
        {error}
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-lg font-medium">No issues found</p>
        <p className="text-muted-foreground mt-1">
          Be the first to submit feedback!
        </p>
      </div>
    );
  }

  const isAppSort = sort === "app-asc" || sort === "app-desc";

  // Group issues by app when sorted by app
  const groupedByApp = isAppSort
    ? issues.reduce<{ appSlug: string; appName: string; issues: IssueWithDetails[] }[]>((groups, issue) => {
        const lastGroup = groups[groups.length - 1];
        if (lastGroup && lastGroup.appSlug === issue.app.slug) {
          lastGroup.issues.push(issue);
        } else {
          groups.push({
            appSlug: issue.app.slug,
            appName: issue.app.displayName,
            issues: [issue],
          });
        }
        return groups;
      }, [])
    : null;

  if (view === "grid") {
    if (groupedByApp) {
      return (
        <div className="space-y-6">
          {groupedByApp.map((group) => {
            const AppIcon = APP_ICON_MAP[group.appSlug] || Layers;
            return (
              <div key={group.appSlug}>
                <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                  <div className="flex h-6 w-6 items-center justify-center rounded bg-primary/10 text-primary">
                    <AppIcon className="h-3.5 w-3.5" />
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">{group.appName}</h3>
                  <span className="text-xs text-muted-foreground">({group.issues.length})</span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.issues.map((issue) => (
                    <IssueCardGrid key={issue.id} issue={issue} onVote={handleVote} onAssignmentChange={handleAssignmentChange} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {issues.map((issue) => (
          <IssueCardGrid key={issue.id} issue={issue} onVote={handleVote} onAssignmentChange={handleAssignmentChange} />
        ))}
      </div>
    );
  }

  if (groupedByApp) {
    return (
      <div className="space-y-6">
        {groupedByApp.map((group) => {
          const AppIcon = APP_ICON_MAP[group.appSlug] || Layers;
          return (
            <div key={group.appSlug}>
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                <div className="flex h-6 w-6 items-center justify-center rounded bg-primary/10 text-primary">
                  <AppIcon className="h-3.5 w-3.5" />
                </div>
                <h3 className="text-sm font-semibold text-foreground">{group.appName}</h3>
                <span className="text-xs text-muted-foreground">({group.issues.length})</span>
              </div>
              <div className="space-y-4">
                {group.issues.map((issue) => (
                  <IssueCard key={issue.id} issue={issue} onVote={handleVote} onAssignmentChange={handleAssignmentChange} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {issues.map((issue) => (
        <IssueCard key={issue.id} issue={issue} onVote={handleVote} onAssignmentChange={handleAssignmentChange} />
      ))}
    </div>
  );
}
