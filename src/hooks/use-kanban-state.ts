"use client";

import { useState, useCallback, useEffect } from "react";
import { useFeedbackAgentRefresh } from "@/hooks/use-feedback-agent-refresh";
import { toast } from "sonner";
import type { IssueStatus, IssueListItem } from "@/types";

const ITEMS_PER_PAGE = 20;

interface UseKanbanStateProps {
  typeFilter?: string;
  appFilter?: string;
  assignedToFilter?: string;
  sort?: string;
  showHidden?: boolean;
  classificationFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  dateField?: string;
  search?: string;
  reviewed?: string;
  enabled?: boolean;
}

interface ColumnState {
  issues: IssueListItem[];
  page: number;
  hasMore: boolean;
  isLoading: boolean;
}

type ColumnStates = Record<IssueStatus, ColumnState>;

const STATUSES: IssueStatus[] = [
  "open",
  "investigating",
  "planned",
  "in_progress",
  "back_burner",
  "shipped",
  "wont_fix",
];

const initialColumnState = (): ColumnState => ({
  issues: [],
  page: 1,
  hasMore: true,
  isLoading: false,
});

const statusLabels: Record<IssueStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  planned: "Planned",
  in_progress: "In Progress",
  back_burner: "Back Burner",
  shipped: "Shipped",
  wont_fix: "Won't Fix",
};

export function useKanbanState({
  typeFilter = "all",
  appFilter = "all",
  assignedToFilter = "all",
  sort = "new",
  showHidden = false,
  classificationFilter,
  dateFrom,
  dateTo,
  dateField,
  search,
  reviewed,
  enabled = true
}: UseKanbanStateProps = {}) {
  const [columns, setColumns] = useState<ColumnStates>(() =>
    STATUSES.reduce((acc, status) => {
      acc[status] = initialColumnState();
      return acc;
    }, {} as ColumnStates)
  );

  // Fetch issues for a specific status column
  const fetchColumn = useCallback(
    async (status: IssueStatus, page: number = 1, append: boolean = false) => {
      setColumns((prev) => ({
        ...prev,
        [status]: { ...prev[status], isLoading: true },
      }));

      try {
        const params = new URLSearchParams();
        params.set("status", status);
        params.set("sort", sort);
        if (showHidden) params.set("showHidden", "true");
        if (classificationFilter) params.set("classification", classificationFilter);
        params.set("page", String(page));
        params.set("limit", String(ITEMS_PER_PAGE));
        if (typeFilter !== "all") params.set("type", typeFilter);
        if (appFilter !== "all") params.set("appId", appFilter);
        if (assignedToFilter && assignedToFilter !== "all") {
          if (assignedToFilter.startsWith("me:")) {
            params.set("assignedTo", assignedToFilter.slice(3));
          } else {
            params.set("assignedTo", assignedToFilter);
          }
        }
        if (dateFrom) params.set("dateFrom", dateFrom);
        if (dateTo) params.set("dateTo", dateTo);
        if (dateField) params.set("dateField", dateField);
        if (search) params.set("search", search);
        if (reviewed && reviewed !== "all") params.set("reviewed", reviewed);

        const res = await fetch(`/api/issues?${params.toString()}`);
        const data = await res.json();

        if (data.success) {
          const rawIssues = data.data.issues ?? data.data;
          // Transform IssueWithDetails to IssueListItem format
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const issues: IssueListItem[] = rawIssues.map((issue: any) => ({
            id: issue.id,
            title: issue.title,
            type: issue.type,
            status: issue.status,
            isHidden: issue.isHidden ?? false,
            isLocked: issue.isLocked ?? false,
            createdAt: issue.createdAt,
            app: issue.app,
            createdBy: issue.createdBy,
            assignedTo: issue.assignedTo ?? null,
            _count: {
              votes: issue._count?.votes ?? issue.votesCount ?? 0,
              comments: issue._count?.comments ?? issue.commentsCount ?? 0,
            },
            hasVoted: issue.hasVoted,

          }));
          setColumns((prev) => ({
            ...prev,
            [status]: {
              issues: append
                ? [...prev[status].issues, ...issues]
                : issues,
              page,
              hasMore: issues.length === ITEMS_PER_PAGE,
              isLoading: false,
            },
          }));
        } else {
          throw new Error(data.error || "Failed to fetch issues");
        }
      } catch (error) {
        console.error(`Failed to fetch ${status} issues:`, error);
        setColumns((prev) => ({
          ...prev,
          [status]: { ...prev[status], isLoading: false },
        }));
        toast.error(`Failed to load ${statusLabels[status]} issues`);
      }
    },
    [typeFilter, appFilter, assignedToFilter, sort, showHidden, classificationFilter, dateFrom, dateTo, dateField, search, reviewed]
  );

  // Initial fetch for all columns (only when enabled)
  useEffect(() => {
    if (enabled) {
      STATUSES.forEach((status) => fetchColumn(status, 1, false));
    }
  }, [fetchColumn, enabled]);

  // Load more for a specific column
  const loadMore = useCallback(
    (status: IssueStatus) => {
      const column = columns[status];
      if (!column.isLoading && column.hasMore) {
        fetchColumn(status, column.page + 1, true);
      }
    },
    [columns, fetchColumn]
  );

  // Optimistic status change with rollback
  const changeStatus = useCallback(
    async (issueId: string, newStatus: IssueStatus) => {
      // Find the issue and its current status
      let sourceStatus: IssueStatus | null = null;
      let issue: IssueListItem | null = null;

      for (const status of STATUSES) {
        const found = columns[status].issues.find((i) => i.id === issueId);
        if (found) {
          sourceStatus = status;
          issue = found;
          break;
        }
      }

      if (!sourceStatus || !issue) return;

      // Optimistic update
      const updatedIssue = { ...issue, status: newStatus };
      setColumns((prev) => ({
        ...prev,
        [sourceStatus!]: {
          ...prev[sourceStatus!],
          issues: prev[sourceStatus!].issues.filter((i) => i.id !== issueId),
        },
        [newStatus]: {
          ...prev[newStatus],
          issues: [updatedIssue, ...prev[newStatus].issues],
        },
      }));

      try {
        const res = await fetch(`/api/admin/issues/${issueId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || "Failed to update status");
        }

        toast.success(`Issue moved to ${statusLabels[newStatus]}`);
      } catch (error) {
        // Rollback on error
        setColumns((prev) => ({
          ...prev,
          [newStatus]: {
            ...prev[newStatus],
            issues: prev[newStatus].issues.filter((i) => i.id !== issueId),
          },
          [sourceStatus!]: {
            ...prev[sourceStatus!],
            issues: [issue!, ...prev[sourceStatus!].issues],
          },
        }));
        toast.error("Failed to update issue status");
        console.error("Status change failed:", error);
      }
    },
    [columns]
  );

  // Refetch all columns
  const refetch = useCallback(() => {
    STATUSES.forEach((status) => fetchColumn(status, 1, false));
  }, [fetchColumn]);
  useFeedbackAgentRefresh("issues", refetch, enabled);

  return {
    issuesByStatus: STATUSES.reduce(
      (acc, status) => {
        acc[status] = columns[status].issues;
        return acc;
      },
      {} as Record<IssueStatus, IssueListItem[]>
    ),
    hasMoreByStatus: STATUSES.reduce(
      (acc, status) => {
        acc[status] = columns[status].hasMore;
        return acc;
      },
      {} as Record<IssueStatus, boolean>
    ),
    loadingByStatus: STATUSES.reduce(
      (acc, status) => {
        acc[status] = columns[status].isLoading;
        return acc;
      },
      {} as Record<IssueStatus, boolean>
    ),
    changeStatus,
    handleStatusChange: changeStatus, // alias for KanbanBoard compatibility
    loadMore,
    refetch,
  };
}
