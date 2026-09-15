"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChevronUp,
  MessageSquare,
  AlertTriangle,
  Bug,
  Lightbulb,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_ICON_MAP, APP_COLOR_MAP } from "@/components/app-picker";
import type { IssueType } from "@/types";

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

const DEFAULT_COLORS: [string, string, string] = [
  "bg-gray-100 dark:bg-gray-900/40",
  "text-gray-600 dark:text-gray-400",
  "",
];

interface KanbanIssue {
  id: string;
  title: string;
  type: IssueType;
  status: string;
  app: { slug: string; displayName: string };
  votesCount?: number;
  commentsCount?: number;
  hasVoted?: boolean;
  _count?: { votes: number; comments: number };
}

interface UserKanbanCardProps {
  issue: KanbanIssue;
  onVote?: (issueId: string, hasVoted: boolean) => void;
}

export function UserKanbanCard({ issue, onVote }: UserKanbanCardProps) {
  const type = typeConfig[issue.type];
  const TypeIcon = type.icon;
  const AppIcon = APP_ICON_MAP[issue.app.slug];
  const [appBg, appFg] = APP_COLOR_MAP[issue.app.slug] || DEFAULT_COLORS;

  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-3 space-y-2">
        {/* App + title */}
        <div className="flex items-start gap-2">
          {AppIcon ? (
            <div
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-md mt-0.5",
                appBg,
                appFg
              )}
            >
              <AppIcon className="h-3.5 w-3.5" />
            </div>
          ) : (
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted mt-0.5">
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
          )}
          <Link
            href={`/issues/${issue.id}`}
            className="font-medium text-sm hover:underline hover:text-primary line-clamp-2 flex-1"
          >
            {issue.title}
          </Link>
        </div>

        {/* Type badge */}
        <div className="flex items-center gap-1.5">
          <Badge variant="secondary" className={cn("text-[10px] py-0", type.color)}>
            <TypeIcon className="mr-1 h-2.5 w-2.5" />
            {type.label}
          </Badge>
          <span className="text-[10px] text-muted-foreground truncate">
            {issue.app.displayName}
          </span>
        </div>

        {/* Footer: votes + comments */}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-auto gap-1 px-1.5 py-0.5 text-xs",
              issue.hasVoted && "text-primary"
            )}
            onClick={() =>
              onVote?.(
                issue.id,
                issue.hasVoted ?? false
              )
            }
          >
            <ChevronUp
              className={cn(
                "h-3.5 w-3.5",
                issue.hasVoted && "fill-current"
              )}
            />
            <span className="font-semibold">{issue.votesCount ?? issue._count?.votes ?? 0}</span>
          </Button>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <MessageSquare className="h-3 w-3" />
            {issue.commentsCount ?? issue._count?.comments ?? 0}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
