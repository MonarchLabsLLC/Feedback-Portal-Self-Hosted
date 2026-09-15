"use client";

import { useState, useEffect, useCallback } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import {
  AlertTriangle,
  ArrowLeft,
  Bug,
  Lightbulb,
  ChevronUp,
  MessageSquare,
  Eye,
  ShieldCheck,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import type { IssueWithDetails, UserRole } from "@/types";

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

interface Comment {
  id: string;
  body: string;
  isStaff: boolean;
  createdAt: string;
  updatedAt?: string;
  votesCount: number;
  user: {
    id: string;
    name: string | null;
    email: string;
    role: UserRole;
  };
}

interface IssuePreviewDialogProps {
  issueId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminCloseoutNote?: string | null;
}

export function IssuePreviewDialog({
  ...props
}: IssuePreviewDialogProps) {
  return <IssuePreviewContent key={`${props.issueId}:${props.open}`} {...props} />;
}

function IssuePreviewContent({
  issueId,
  open,
  onOpenChange,
  adminCloseoutNote,
}: IssuePreviewDialogProps) {
  const [issue, setIssue] = useState<IssueWithDetails | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(Boolean(issueId && open));
  const [view, setView] = useState<"summary" | "full">("summary");

  // Fetch issue data
  useEffect(() => {
    if (!issueId || !open) return;

    const controller = new AbortController();
    fetch(`/api/issues/${issueId}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && !controller.signal.aborted) {
          setIssue(data.data);
        }
      })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [issueId, open]);

  // Fetch comments when switching to full view
  const fetchComments = useCallback(async () => {
    if (!issueId) return;
    try {
      const res = await fetch(`/api/issues/${issueId}/comments`);
      const data = await res.json();
      if (data.success) {
        setComments(data.data);
      }
    } catch (err) {
      console.error("Failed to fetch comments:", err);
    }
  }, [issueId]);

  const handleViewFull = () => {
    setView("full");
    fetchComments();
  };

  const type = issue ? typeConfig[issue.type] : null;
  const TypeIcon = type?.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`max-h-[85vh] overflow-y-auto ${
          view === "full" ? "sm:max-w-2xl" : "sm:max-w-lg"
        }`}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {view === "full" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => setView("summary")}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            {view === "summary" ? "Issue Summary" : "Full Ticket"}
          </DialogTitle>
        </DialogHeader>

        {loading && (
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        )}

        {!loading && issue && view === "summary" && (
          <SummaryView
            issue={issue}
            type={type}
            TypeIcon={TypeIcon}
            onViewFull={handleViewFull}
            adminCloseoutNote={adminCloseoutNote}
          />
        )}

        {!loading && issue && view === "full" && (
          <FullTicketView
            issue={issue}
            type={type}
            TypeIcon={TypeIcon}
            comments={comments}
            adminCloseoutNote={adminCloseoutNote}
          />
        )}

        {!loading && !issue && issueId && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Issue not found.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ----------------- Summary View -----------------

function SummaryView({
  issue,
  type,
  TypeIcon,
  onViewFull,
  adminCloseoutNote,
}: {
  issue: IssueWithDetails;
  type: (typeof typeConfig)[keyof typeof typeConfig] | null;
  TypeIcon: React.ComponentType<{ className?: string }> | undefined;
  onViewFull: () => void;
  adminCloseoutNote?: string | null;
}) {
  return (
    <div className="space-y-4">
      {/* Badges */}
      <div className="flex flex-wrap items-center gap-2">
        {type && TypeIcon && (
          <Badge variant="secondary" className={type.color}>
            <TypeIcon className="mr-1 h-3 w-3" />
            {type.label}
          </Badge>
        )}
        <Badge variant="outline">{issue.app.displayName}</Badge>
        <Badge
          variant="secondary"
          className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
        >
          Shipped
        </Badge>
      </div>

      {/* Title */}
      <h3 className="text-lg font-semibold leading-tight">{issue.title}</h3>

      {/* Body */}
      <div className="prose prose-sm dark:prose-invert max-w-none">
        <ReactMarkdown>{issue.body}</ReactMarkdown>
      </div>

      {/* Admin closeout note */}
      {adminCloseoutNote && (
        <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2.5 dark:border-green-900/50 dark:bg-green-950/30">
          <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-600 dark:text-green-400" />
          <div>
            <p className="text-xs font-medium text-green-800 dark:text-green-300">
              Admin Resolution
            </p>
            <p className="mt-0.5 text-sm text-green-700 dark:text-green-400">
              {adminCloseoutNote}
            </p>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-1">
          <ChevronUp className="h-4 w-4" />
          {issue.votesCount} votes
        </span>
        <span className="flex items-center gap-1">
          <MessageSquare className="h-4 w-4" />
          {issue.commentsCount} comments
        </span>
        <span>
          {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
        </span>
      </div>

      {/* View full ticket button */}
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={onViewFull}
      >
        <Eye className="mr-2 h-3.5 w-3.5" />
        View Full Ticket
      </Button>
    </div>
  );
}

// ----------------- Full Ticket View -----------------

function FullTicketView({
  issue,
  type,
  TypeIcon,
  comments,
  adminCloseoutNote,
}: {
  issue: IssueWithDetails;
  type: (typeof typeConfig)[keyof typeof typeConfig] | null;
  TypeIcon: React.ComponentType<{ className?: string }> | undefined;
  comments: Comment[];
  adminCloseoutNote?: string | null;
}) {
  return (
    <div className="space-y-5">
      {/* Badges */}
      <div className="flex flex-wrap items-center gap-2">
        {type && TypeIcon && (
          <Badge variant="secondary" className={type.color}>
            <TypeIcon className="mr-1 h-3 w-3" />
            {type.label}
          </Badge>
        )}
        <Badge variant="outline">{issue.app.displayName}</Badge>
        <Badge
          variant="secondary"
          className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
        >
          Shipped
        </Badge>
      </div>

      {/* Title */}
      <h3 className="text-lg font-semibold leading-tight">{issue.title}</h3>

      {/* Submitted by */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>
          Submitted by{" "}
          <span className="font-medium text-foreground">
            {issue.createdBy.name || issue.createdBy.email}
          </span>
        </span>
        <span>&middot;</span>
        <span>
          {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
        </span>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-1">
          <ChevronUp className="h-4 w-4" />
          {issue.votesCount} votes
        </span>
        <span className="flex items-center gap-1">
          <MessageSquare className="h-4 w-4" />
          {issue.commentsCount} comments
        </span>
      </div>

      <Separator />

      {/* Body */}
      <div className="prose prose-sm dark:prose-invert max-w-none">
        <ReactMarkdown>{issue.body}</ReactMarkdown>
      </div>

      {/* Admin closeout note */}
      {adminCloseoutNote && (
        <>
          <Separator />
          <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-2.5 dark:border-green-900/50 dark:bg-green-950/30">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-600 dark:text-green-400" />
            <div>
              <p className="text-xs font-medium text-green-800 dark:text-green-300">
                Admin Resolution
              </p>
              <p className="mt-0.5 text-sm text-green-700 dark:text-green-400">
                {adminCloseoutNote}
              </p>
            </div>
          </div>
        </>
      )}

      {/* Comments */}
      {comments.length > 0 && (
        <>
          <Separator />
          <div>
            <h4 className="mb-3 text-sm font-semibold">
              Comments ({comments.length})
            </h4>
            <div className="space-y-4">
              {comments.map((comment) => (
                <CommentItem key={comment.id} comment={comment} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ----------------- Comment Item -----------------

function CommentItem({ comment }: { comment: Comment }) {
  const initials = comment.user.name
    ? comment.user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : comment.user.email.slice(0, 2).toUpperCase();

  return (
    <div className="flex gap-3">
      <Avatar className="h-7 w-7">
        <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">
            {comment.user.name || comment.user.email}
          </span>
          {comment.isStaff && (
            <Badge variant="secondary" className="text-[10px] px-1 py-0">
              Staff
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(comment.createdAt), {
              addSuffix: true,
            })}
          </span>
        </div>
        <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">
          {comment.body}
        </p>
        {comment.votesCount > 0 && (
          <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <ChevronUp className="h-3 w-3" />
            {comment.votesCount}
          </div>
        )}
      </div>
    </div>
  );
}
