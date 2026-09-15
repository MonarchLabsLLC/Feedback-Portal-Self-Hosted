"use client";

import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ChevronUp,
  MessageSquare,
  AlertTriangle,
  Bug,
  Lightbulb,
  GripVertical,
  EyeOff,
  Lock,
  Rocket,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { IssueListItem, IssueType } from "@/types";

interface KanbanCardProps {
  issue: IssueListItem;
  isDragging?: boolean;
}

const typeConfig: Record<
  IssueType,
  { icon: typeof Bug; label: string; color: string }
> = {
  critical: {
    icon: AlertTriangle,
    label: "Critical",
    color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  bug: {
    icon: Bug,
    label: "Bug",
    color: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
  },
  feature: {
    icon: Lightbulb,
    label: "Feature",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
};

export function KanbanCard({ issue, isDragging }: KanbanCardProps) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: issue.id,
    data: { issue },
  });

  const style = transform
    ? {
        transform: CSS.Translate.toString(transform),
      }
    : undefined;

  const type = typeConfig[issue.type];
  const TypeIcon = type.icon;

  return (
    <Card
      ref={setNodeRef}
      style={style}
      className={cn(
        "cursor-grab active:cursor-grabbing transition-shadow",
        isDragging && "opacity-50 shadow-lg ring-2 ring-primary",
        issue.isHidden && "opacity-60"
      )}
      {...listeners}
      {...attributes}
    >
      <CardContent className="p-3 space-y-2">
        {/* Header with drag handle */}
        <div className="flex items-start gap-2">
          <GripVertical className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          {issue.isReviewed && (
            <span title="Reviewed">
              <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0 mt-0.5" />
            </span>
          )}
          <div className="flex-1 min-w-0">
            <Link
              href={`/issues/${issue.id}`}
              className="font-medium text-sm hover:underline line-clamp-2"
              onClick={(e) => e.stopPropagation()}
            >
              {issue.title}
            </Link>
            {issue.createdBy?.email && (
              <p className="text-[10px] text-muted-foreground truncate">{issue.createdBy.email}</p>
            )}
          </div>
        </div>

        {/* Badges row */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary" className={cn("text-xs py-0", type.color)}>
            <TypeIcon className="mr-1 h-3 w-3" />
            {type.label}
          </Badge>
          <Badge variant="outline" className="text-xs py-0">
            {issue.app.displayName}
          </Badge>
          {issue.isHidden && (
            <span title="Hidden">
              <EyeOff className="h-3 w-3 text-muted-foreground" />
            </span>
          )}
          {issue.isLocked && (
            <span title="Locked">
              <Lock className="h-3 w-3 text-muted-foreground" />
            </span>
          )}

        </div>

        {/* Footer stats */}
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <ChevronUp className="h-3 w-3" />
              {issue._count?.votes ?? 0}
            </span>
            <span className="flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {issue._count?.comments ?? 0}
            </span>
          </div>
          {issue.assignedTo && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
              {issue.assignedTo.name}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
