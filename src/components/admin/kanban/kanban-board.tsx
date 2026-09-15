"use client";

import { useState, useCallback } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import { KanbanColumn } from "./kanban-column";
import { KanbanCard } from "./kanban-card";
import type { IssueStatus, IssueListItem } from "@/types";

const STATUS_COLUMNS: { status: IssueStatus; title: string; color: string }[] = [
  { status: "open", title: "Open", color: "bg-gray-500" },
  { status: "investigating", title: "Investigating", color: "bg-yellow-500" },
  { status: "planned", title: "Planned", color: "bg-purple-500" },
  { status: "in_progress", title: "In Progress", color: "bg-blue-500" },
  { status: "back_burner", title: "Back Burner", color: "bg-amber-500" },
  { status: "shipped", title: "Shipped", color: "bg-green-500" },
  { status: "wont_fix", title: "Won't Fix", color: "bg-gray-400" },
];

interface KanbanBoardProps {
  issuesByStatus: Record<IssueStatus, IssueListItem[]>;
  hasMoreByStatus: Record<IssueStatus, boolean>;
  loadingByStatus: Record<IssueStatus, boolean>;
  onStatusChange: (issueId: string, newStatus: IssueStatus) => Promise<void>;
  onLoadMore: (status: IssueStatus) => void;
}

export function KanbanBoard({
  issuesByStatus,
  hasMoreByStatus,
  loadingByStatus,
  onStatusChange,
  onLoadMore,
}: KanbanBoardProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeIssue, setActiveIssue] = useState<IssueListItem | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require 8px movement before drag starts
      },
    })
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const { active } = event;
    setActiveId(active.id as string);
    setActiveIssue(active.data.current?.issue as IssueListItem);
  }, []);

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveId(null);
      setActiveIssue(null);

      if (!over) return;

      const issueId = active.id as string;
      const newStatus = over.id as IssueStatus;
      const issue = active.data.current?.issue as IssueListItem;

      // Only update if status actually changed
      if (issue && issue.status !== newStatus) {
        await onStatusChange(issueId, newStatus);
      }
    },
    [onStatusChange]
  );

  const handleDragCancel = useCallback(() => {
    setActiveId(null);
    setActiveIssue(null);
  }, []);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="flex gap-4 overflow-x-auto pb-4">
        {STATUS_COLUMNS.map(({ status, title, color }) => (
          <KanbanColumn
            key={status}
            status={status}
            title={title}
            color={color}
            issues={issuesByStatus[status] || []}
            hasMore={hasMoreByStatus[status] || false}
            isLoading={loadingByStatus[status] || false}
            activeId={activeId}
            onLoadMore={() => onLoadMore(status)}
          />
        ))}
      </div>

      {/* Drag overlay for visual feedback */}
      <DragOverlay>
        {activeIssue ? (
          <div className="rotate-3 scale-105">
            <KanbanCard issue={activeIssue} isDragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
