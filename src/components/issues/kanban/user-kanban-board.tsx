"use client";

import { UserKanbanColumn } from "./user-kanban-column";
import type { IssueStatus } from "@/types";

const STATUS_COLUMNS: { status: IssueStatus; title: string; color: string }[] = [
  { status: "open", title: "Open", color: "bg-gray-500" },
  { status: "investigating", title: "Investigating", color: "bg-yellow-500" },
  { status: "planned", title: "Planned", color: "bg-purple-500" },
  { status: "in_progress", title: "In Progress", color: "bg-blue-500" },
  { status: "back_burner", title: "Back Burner", color: "bg-amber-500" },
  { status: "shipped", title: "Shipped", color: "bg-green-500" },
  { status: "wont_fix", title: "Won't Fix", color: "bg-gray-400" },
];

interface UserKanbanBoardProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  issuesByStatus: Record<IssueStatus, any[]>;
  hasMoreByStatus: Record<IssueStatus, boolean>;
  loadingByStatus: Record<IssueStatus, boolean>;
  onLoadMore: (status: IssueStatus) => void;
  onVote?: (issueId: string, hasVoted: boolean) => void;
}

export function UserKanbanBoard({
  issuesByStatus,
  hasMoreByStatus,
  loadingByStatus,
  onLoadMore,
  onVote,
}: UserKanbanBoardProps) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {STATUS_COLUMNS.map(({ status, title, color }) => (
        <UserKanbanColumn
          key={status}
          status={status}
          title={title}
          color={color}
          issues={issuesByStatus[status] || []}
          hasMore={hasMoreByStatus[status] || false}
          isLoading={loadingByStatus[status] || false}
          onLoadMore={() => onLoadMore(status)}
          onVote={onVote}
        />
      ))}
    </div>
  );
}
