"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  ChevronUp,
  MessageSquare,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Circle,
  FileCode2,
  Github,
  Lightbulb,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { stripMarkdown } from "@/lib/strip-markdown";
import { APP_ICON_MAP, APP_COLOR_MAP } from "@/components/app-picker";
import { AssigneeSelector } from "./assignee-selector";
import { useViewMode } from "@/components/providers/view-mode-provider";
import { useAuth } from "@/hooks/useAuth";
import type { IssueWithDetails } from "@/types";

const typeConfig = {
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

const statusConfig: Record<string, { label: string; color: string }> = {
  open: { label: "Open", color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  investigating: { label: "Investigating", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400" },
  planned: { label: "Planned", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
  in_progress: { label: "In Progress", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  shipped: { label: "Shipped", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  wont_fix: { label: "Won't Fix", color: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
};

const DEFAULT_COLORS: [string, string, string] = [
  "bg-gray-100 dark:bg-gray-900/40",
  "text-gray-600 dark:text-gray-400",
  "",
];

interface IssueCardGridProps {
  issue: IssueWithDetails;
  onVote?: (issueId: string, hasVoted: boolean) => void;
  onAssignmentChange?: (issueId: string, assignedTo: { id: string; name: string } | null) => void;
}

export function IssueCardGrid({ issue, onVote, onAssignmentChange }: IssueCardGridProps) {
  const { user } = useAuth();
  const { isAdminView } = useViewMode();
  const hasAdminRole = user?.role === "admin" || user?.role === "superadmin" || user?.role === "support";
  const isAdmin = hasAdminRole && isAdminView;

  const type = typeConfig[issue.type];
  const status = statusConfig[issue.status] || statusConfig.open;
  const TypeIcon = type.icon;
  const AppIcon = APP_ICON_MAP[issue.app.slug];
  const [appBg, appFg] = APP_COLOR_MAP[issue.app.slug] || DEFAULT_COLORS;

  return (
    <Card className="group flex flex-col transition-all hover:shadow-lg hover:-translate-y-0.5">
      <CardContent className="flex flex-1 flex-col p-4">
        {/* Top: App icon + badges + admin indicators */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            {AppIcon && (
              <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", appBg, appFg)}>
                <AppIcon className="h-4 w-4" />
              </div>
            )}
            <span className="text-xs font-medium text-muted-foreground truncate">
              {issue.app.displayName}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && (
              <>
                <span title={issue.isReviewed ? "Reviewed" : "Not reviewed"}>
                  {issue.isReviewed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-muted-foreground/30" />
                  )}
                </span>


              </>
            )}
            <Badge variant="secondary" className={cn("text-[10px]", status.color)}>
              {status.label}
            </Badge>
          </div>
        </div>

        {/* Title */}
        <Link
          href={`/issues/${issue.id}`}
          className="group-hover:text-primary font-semibold text-sm text-foreground hover:underline line-clamp-2 mb-2"
        >
          {issue.title}
        </Link>

        {/* Body preview */}
        <p className="text-xs text-muted-foreground line-clamp-3 mb-3 flex-1">
          {stripMarkdown(issue.body)}
        </p>

        {/* Footer: type badge + vote + comments */}
        <div className="flex items-center justify-between pt-3 border-t">
          <Badge variant="secondary" className={cn("text-[10px]", type.color)}>
            <TypeIcon className="mr-1 h-3 w-3" />
            {type.label}
          </Badge>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{issue.commentsCount}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-auto gap-1 px-2 py-1 text-xs",
                issue.hasVoted && "text-primary"
              )}
              onClick={() => onVote?.(issue.id, issue.hasVoted)}
            >
              <ChevronUp className={cn("h-4 w-4", issue.hasVoted && "fill-current")} />
              <span className="font-semibold">{issue.votesCount}</span>
            </Button>
          </div>
        </div>

        {/* Timestamp + Assignee */}
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <span>{formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}</span>
          <AssigneeSelector
            issueId={issue.id}
            assignedTo={issue.assignedTo}
            compact
            onAssignmentChange={(assignedTo) => onAssignmentChange?.(issue.id, assignedTo)}
          />
        </div>
      </CardContent>
    </Card>
  );
}
