"use client";

import { useDroppable } from "@dnd-kit/core";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { KanbanCard } from "./kanban-card";
import type { IssueStatus, IssueListItem } from "@/types";

interface KanbanColumnProps {
  status: IssueStatus;
  title: string;
  color: string;
  issues: IssueListItem[];
  hasMore: boolean;
  isLoading: boolean;
  activeId: string | null;
  onLoadMore: () => void;
}

export function KanbanColumn({
  status,
  title,
  color,
  issues,
  hasMore,
  isLoading,
  activeId,
  onLoadMore,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: { status },
  });

  return (
    <div className="flex flex-col h-full min-w-[280px] max-w-[320px]">
      {/* Column header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 rounded-t-lg border-b">
        <div className={cn("h-2.5 w-2.5 rounded-full", color)} />
        <h3 className="font-medium text-sm">{title}</h3>
        <span className="ml-auto text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
          {issues.length}
        </span>
      </div>

      {/* Droppable area */}
      <div
        ref={setNodeRef}
        className={cn(
          "flex-1 bg-muted/30 rounded-b-lg border border-t-0 transition-colors",
          isOver && "bg-primary/10 border-primary/50"
        )}
      >
        <ScrollArea className="h-[calc(100vh-280px)]">
          <div className="p-2 space-y-2">
            {issues.map((issue) => (
              <KanbanCard
                key={issue.id}
                issue={issue}
                isDragging={activeId === issue.id}
              />
            ))}

            {/* Load more button */}
            {hasMore && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-xs"
                onClick={onLoadMore}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : null}
                Load more
              </Button>
            )}

            {/* Loading skeletons */}
            {isLoading && issues.length === 0 && (
              <>
                {[...Array(3)].map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full" />
                ))}
              </>
            )}

            {/* Empty state */}
            {!isLoading && issues.length === 0 && (
              <div className="text-center py-8 text-xs text-muted-foreground">
                No issues
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
