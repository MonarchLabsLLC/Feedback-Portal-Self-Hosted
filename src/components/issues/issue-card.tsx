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
  Eye,
  EyeOff,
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
  back_burner: { label: "Back Burner", color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  shipped: { label: "Shipped", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  wont_fix: { label: "Won't Fix", color: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
};

interface IssueCardProps {
  issue: IssueWithDetails;
  onVote?: (issueId: string, hasVoted: boolean) => void;
  onAssignmentChange?: (issueId: string, assignedTo: { id: string; name: string } | null) => void;
}

export function IssueCard({ issue, onVote, onAssignmentChange }: IssueCardProps) {
  const { user } = useAuth();
  const { isAdminView } = useViewMode();
  const hasAdminRole = user?.role === "admin" || user?.role === "superadmin" || user?.role === "support";
  const isAdmin = hasAdminRole && isAdminView;

  const type = typeConfig[issue.type];
  const status = statusConfig[issue.status] || statusConfig.open;
  const TypeIcon = type.icon;

  const initials = issue.createdBy.name
    ? issue.createdBy.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : issue.createdBy.email.slice(0, 2).toUpperCase();

  return (
    <Card className={cn("group transition-shadow hover:shadow-md", issue.isHidden && "opacity-60")}>
      <CardContent className="flex gap-3 p-3 sm:gap-4 sm:p-4">
        {/* Vote button */}
        <div className="flex flex-col items-center">
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "h-auto flex-col gap-0 px-2 py-1",
              issue.hasVoted && "text-primary"
            )}
            onClick={() => onVote?.(issue.id, issue.hasVoted)}
          >
            <ChevronUp className={cn("h-5 w-5", issue.hasVoted && "fill-current")} />
            <span className="text-sm font-semibold">{issue.votesCount}</span>
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex-1 min-w-0">
              {/* Title */}
              <Link
                href={`/issues/${issue.id}`}
                className="group-hover:text-primary font-medium text-foreground hover:underline line-clamp-2"
              >
                {issue.title}
              </Link>

              {/* Meta */}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="secondary" className={cn("text-xs", type.color)}>
                  <TypeIcon className="mr-1 h-3 w-3" />
                  {type.label}
                </Badge>
                <Badge variant="secondary" className={cn("text-xs", status.color)}>
                  {status.label}
                </Badge>
                <span className="text-xs">•</span>
                <span className="text-xs">{issue.app.displayName}</span>
                {issue.isHidden && (
                  <EyeOff className="h-3 w-3 text-muted-foreground" />
                )}
              </div>
            </div>

            {/* Top-right: Admin indicators + Assignee */}
            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && (
                <>
                  <span title={issue.isReviewed ? "Reviewed" : "Not reviewed"}>
                    {issue.isReviewed ? (
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                    ) : (
                      <Circle className="h-4 w-4 text-muted-foreground/30" />
                    )}
                  </span>


                </>
              )}
              <AssigneeSelector
                issueId={issue.id}
                assignedTo={issue.assignedTo}
                compact
                onAssignmentChange={(assignedTo) => onAssignmentChange?.(issue.id, assignedTo)}
              />
            </div>
          </div>

          {/* Body preview */}
          <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
            {stripMarkdown(issue.body)}
          </p>

          {/* Footer */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 sm:mt-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground sm:gap-3 sm:text-sm">
              <div className="flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{issue.commentsCount}</span>
              </div>
              <div className="flex items-center gap-1">
                <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{issue.watchersCount}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Avatar className="hidden h-6 w-6 sm:flex" title={issue.createdBy.name || issue.createdBy.email}>
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
              <span className="text-xs text-muted-foreground">
                {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
