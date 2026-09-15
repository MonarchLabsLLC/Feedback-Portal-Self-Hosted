"use client";

import { useEffect, useState, use, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { useFeedbackAgentRefresh } from "@/hooks/use-feedback-agent-refresh";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  Check,
  ChevronUp,
  MessageSquare,
  AlertTriangle,
  Bug,
  Lightbulb,
  Loader2,
  Send,
  Pencil,
  X,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { AttachmentUpload } from "@/components/attachments/attachment-upload";
import { InlineImageUpload } from "@/components/attachments/inline-image-upload";
import { type PendingAttachment } from "@/components/wizard/wizard-context";
import { AdminIssueActions } from "@/components/admin/admin-issue-actions";
import { InternalNotes } from "@/components/admin/internal-notes";
import { ReviewedBadge } from "@/components/admin/reviewed-badge";
import { HelpdeskConversation } from "@/components/helpdesk/helpdesk-conversation";
import { CopyButton } from "@/components/ui/copy-button";
import { SaveStatusIndicator } from "@/components/ui/save-status-indicator";
import { VoiceTextarea } from "@/components/voice/voice-textarea";
import { FollowButton } from "@/components/issues/follow-button";
import { AssigneeSelector } from "@/components/issues/assignee-selector";
import { useAutoSave, type SaveStatus } from "@/hooks/use-auto-save";
import { useViewMode } from "@/components/providers/view-mode-provider";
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

const statusConfig: Record<string, { label: string; color: string }> = {
  open: { label: "Open", color: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300" },
  investigating: { label: "Investigating", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400" },
  planned: { label: "Planned", color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
  in_progress: { label: "In Progress", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  back_burner: { label: "Back Burner", color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  shipped: { label: "Shipped", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  wont_fix: { label: "Won't Fix", color: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400" },
};

interface CommentAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

interface Comment {
  id: string;
  body: string;
  isStaff: boolean;
  isHelpdeskReply?: boolean;
  createdAt: Date;
  updatedAt?: Date;
  votesCount: number;
  hasVoted: boolean;
  user: {
    id: string;
    name: string | null;
    email: string;
    role: UserRole;
  };
  attachments: CommentAttachment[];
}

export default function IssueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user } = useAuth();
  const { isAdminView } = useViewMode();
  const [issue, setIssue] = useState<IssueWithDetails | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);

  const hasAdminRole = user?.role === "admin" || user?.role === "support" || user?.role === "superadmin";
  const isAdmin = hasAdminRole && isAdminView;
  const isOwner = user?.id === issue?.createdByUserId;
  const canEdit = isOwner || isAdmin;

  const [error, setError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentAttachments, setCommentAttachments] = useState<PendingAttachment[]>([]);

  // Inline edit state
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingBody, setIsEditingBody] = useState(false);
  const [editedTitle, setEditedTitle] = useState("");
  const [editedBody, setEditedBody] = useState("");
  const [titleSaveStatus, setTitleSaveStatus] = useState<SaveStatus>("idle");
  const [bodySaveStatus, setBodySaveStatus] = useState<SaveStatus>("idle");

  // Initialize edit values when issue loads
  useEffect(() => {
    if (issue) {
      setEditedTitle(issue.title);
      setEditedBody(issue.body);
    }
  }, [issue]);

  // Auto-save title
  const titleAutoSave = useAutoSave({
    data: { title: editedTitle },
    onSave: async (data) => {
      if (!issue || data.title === issue.title) return;
      setTitleSaveStatus("saving");
      const res = await fetch(`/api/issues/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: data.title }),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error);
      setIssue((prev) => prev ? { ...prev, title: data.title } : prev);
    },
    onSuccess: () => setTitleSaveStatus("saved"),
    onError: () => setTitleSaveStatus("error"),
    enabled: isEditingTitle && editedTitle !== issue?.title,
    debounceMs: 1500,
  });

  // Auto-save body
  const bodyAutoSave = useAutoSave({
    data: { body: editedBody },
    onSave: async (data) => {
      if (!issue || data.body === issue.body) return;
      setBodySaveStatus("saving");
      const res = await fetch(`/api/issues/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: data.body }),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error);
      setIssue((prev) => prev ? { ...prev, body: data.body } : prev);
    },
    onSuccess: () => setBodySaveStatus("saved"),
    onError: () => setBodySaveStatus("error"),
    enabled: isEditingBody && editedBody !== issue?.body,
    debounceMs: 1500,
  });

  const fetchIssueData = useCallback(async () => {
    try {
      const [issueRes, commentsRes] = await Promise.all([
        fetch(`/api/issues/${id}`),
        fetch(`/api/issues/${id}/comments`),
      ]);

      const issueData = await issueRes.json();
      const commentsData = await commentsRes.json();

      if (!issueData.success) {
        throw new Error(issueData.error);
      }

      setIssue(issueData.data);
      setComments(commentsData.success ? commentsData.data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load issue");
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    fetchIssueData().finally(() => setLoading(false));
  }, [fetchIssueData]);
  useFeedbackAgentRefresh("issue", fetchIssueData);

  const handleVote = async () => {
    if (!issue) return;

    try {
      const res = await fetch(`/api/issues/${id}/vote`, {
        method: issue.hasVoted ? "DELETE" : "POST",
      });
      const data = await res.json();

      if (data.success) {
        setIssue({
          ...issue,
          votesCount: data.data.votesCount,
          hasVoted: data.data.hasVoted,
        });
      }
    } catch (err) {
      console.error("Failed to vote:", err);
    }
  };

  const uploadCommentAttachments = async (commentId: string) => {
    if (commentAttachments.length === 0) return [];

    const uploadedAttachments: CommentAttachment[] = [];

    for (const attachment of commentAttachments) {
      try {
        // Get presigned URL
        const presignedRes = await fetch("/api/attachments/presigned-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            commentId,
            fileName: attachment.fileName,
            mimeType: attachment.mimeType,
            sizeBytes: attachment.sizeBytes,
          }),
        });

        const presignedData = await presignedRes.json();
        if (!presignedData.success) {
          throw new Error(presignedData.error || "Failed to get upload URL");
        }

        // Upload to GCS (use compressed version if available)
        const fileToUpload = attachment.compressed || attachment.file;
        const uploadRes = await fetch(presignedData.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": attachment.mimeType },
          body: fileToUpload,
        });

        if (!uploadRes.ok) {
          throw new Error("Failed to upload file");
        }

        uploadedAttachments.push({
          id: presignedData.data.attachmentId,
          fileName: attachment.fileName,
          mimeType: attachment.mimeType,
          sizeBytes: attachment.sizeBytes,
          storageKey: presignedData.data.fileKey,
        });
      } catch (err) {
        console.error(`Failed to upload ${attachment.fileName}:`, err);
        toast.error(`Failed to upload ${attachment.fileName}`);
      }
    }

    return uploadedAttachments;
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || submittingComment) return;

    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/issues/${id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newComment }),
      });
      const data = await res.json();

      if (data.success) {
        const commentId = data.data.id;

        // Upload attachments if any
        let uploadedAttachments: CommentAttachment[] = [];
        if (commentAttachments.length > 0) {
          toast.info("Uploading attachments...");
          uploadedAttachments = await uploadCommentAttachments(commentId);
          if (uploadedAttachments.length > 0) {
            toast.success(`${uploadedAttachments.length} attachment(s) uploaded`);
          }
        }

        // Add comment with attachments to state
        setComments([...comments, { ...data.data, attachments: uploadedAttachments }]);
        setNewComment("");
        setCommentAttachments([]);
        if (issue) {
          setIssue({ ...issue, commentsCount: issue.commentsCount + 1 });
        }
      }
    } catch (err) {
      console.error("Failed to submit comment:", err);
      toast.error("Failed to submit comment");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleEditComment = async (commentId: string, newBody: string) => {
    try {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newBody }),
      });
      const data = await res.json();

      if (data.success) {
        setComments(
          comments.map((c) =>
            c.id === commentId
              ? { ...c, body: data.data.body, updatedAt: data.data.updatedAt }
              : c
          )
        );
        toast.success("Comment updated");
      } else {
        toast.error(data.error || "Failed to update comment");
      }
    } catch (err) {
      console.error("Failed to edit comment:", err);
      toast.error("Failed to update comment");
    }
  };

  const handleCommentVote = async (commentId: string, hasVoted: boolean) => {
    try {
      const res = await fetch(`/api/comments/${commentId}/vote`, {
        method: hasVoted ? "DELETE" : "POST",
      });
      const data = await res.json();

      if (data.success) {
        setComments(
          comments.map((c) =>
            c.id === commentId
              ? { ...c, votesCount: data.data.votesCount, hasVoted: data.data.hasVoted }
              : c
          )
        );
      }
    } catch (err) {
      console.error("Failed to vote on comment:", err);
    }
  };

  const handleCancelTitleEdit = () => {
    setIsEditingTitle(false);
    setEditedTitle(issue?.title || "");
    setTitleSaveStatus("idle");
  };

  const handleCancelBodyEdit = () => {
    setIsEditingBody(false);
    setEditedBody(issue?.body || "");
    setBodySaveStatus("idle");
  };

  if (loading) {
    return <IssueDetailSkeleton />;
  }

  if (error || !issue) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/issues">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
        </div>
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-destructive">{error || "Issue not found"}</p>
            <Button asChild className="mt-4">
              <Link href="/issues">Back to Issues</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const type = typeConfig[issue.type];
  const status = statusConfig[issue.status] || statusConfig.open;
  const TypeIcon = type.icon;

  const creatorInitials = issue.createdBy.name
    ? issue.createdBy.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : issue.createdBy.email.slice(0, 2).toUpperCase();

  const issueUrl = typeof window !== "undefined"
    ? `${window.location.origin}/issues/${issue.id}`
    : `/issues/${issue.id}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/issues">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 basis-48">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className={cn("text-xs", type.color)}>
              <TypeIcon className="mr-1 h-3 w-3" />
              {type.label}
            </Badge>
            <Badge variant="secondary" className={cn("text-xs", status.color)}>
              {status.label}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {issue.app.displayName}
            </span>
          </div>
        </div>

        {/* Reviewed Badge (admin only) */}
        {isAdmin && (
          <ReviewedBadge
            issueId={issue.id}
            isReviewed={issue.isReviewed}
            onToggle={() => fetchIssueData()}
          />
        )}

        {/* Assignee (admin view) */}
        {isAdmin && (
          <AssigneeSelector
            issueId={issue.id}
            assignedTo={issue.assignedTo}
            onAssignmentChange={(assignedTo) => {
              setIssue((prev) => prev ? { ...prev, assignedTo, assignedToMemberId: assignedTo?.id || null } : prev);
            }}
          />
        )}

        {/* Copy Actions */}
        <div className="flex items-center gap-1">
          <CopyButton
            text={issue.title}
            label="Copy title"
            successMessage="Title copied"
            variant="icon"
          />
          <CopyButton
            text={issue.body}
            label="Copy description"
            successMessage="Description copied"
            variant="icon"
          />
          <CopyButton
            text={issueUrl}
            label="Copy link"
            successMessage="Link copied"
            variant="icon"
          />
        </div>
      </div>

      {/* Hidden Issue Banner */}
      {issue.isHidden && (
        <div className="flex items-center gap-2 rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/20 dark:text-yellow-300">
          <EyeOff className="h-4 w-4 shrink-0" />
          {isAdmin
            ? "This issue is hidden from public view."
            : "This issue has been hidden by the system administrator. Only you and the admin team can see it."}
        </div>
      )}

      {/* Issue Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex gap-4">
            {/* Vote */}
            <div className="flex flex-col items-center">
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  "h-auto flex-col gap-0 px-3 py-2",
                  issue.hasVoted && "text-primary"
                )}
                onClick={handleVote}
              >
                <ChevronUp className={cn("h-6 w-6", issue.hasVoted && "fill-current")} />
                <span className="text-lg font-bold">{issue.votesCount}</span>
              </Button>
            </div>

            {/* Content */}
            <div className="flex-1">
              {/* Editable Title */}
              {isEditingTitle ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Input
                      value={editedTitle}
                      onChange={(e) => setEditedTitle(e.target.value)}
                      className="text-xl font-bold"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Escape") handleCancelTitleEdit();
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={handleCancelTitleEdit}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <SaveStatusIndicator status={titleSaveStatus} />
                </div>
              ) : (
                <div className="group flex items-start gap-2">
                  <h1 className="text-xl font-bold">{issue.title}</h1>
                  {canEdit && !issue.isLocked && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => setIsEditingTitle(true)}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              )}

              {/* Meta */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <div className="flex flex-wrap items-center gap-2">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-xs">{creatorInitials}</AvatarFallback>
                  </Avatar>
                  <span>{issue.createdBy.name || issue.createdBy.email}</span>
                  {isAdmin && (
                    <span className="break-all text-xs text-muted-foreground">
                      ({issue.createdBy.email})
                    </span>
                  )}
                </div>
                <span>•</span>
                <span>{formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}</span>
              </div>

              {/* Editable Body */}
              {isEditingBody ? (
                <div className="mt-4 space-y-1">
                  <div className="flex items-start gap-2">
                    <Textarea
                      value={editedBody}
                      onChange={(e) => setEditedBody(e.target.value)}
                      rows={6}
                      className="flex-1"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Escape") handleCancelBodyEdit();
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={handleCancelBodyEdit}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <SaveStatusIndicator status={bodySaveStatus} />
                </div>
              ) : (
                <div className="group mt-4 prose prose-sm dark:prose-invert max-w-none relative">
                  <ReactMarkdown>{issue.body}</ReactMarkdown>
                  {canEdit && !issue.isLocked && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute top-0 right-0 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={() => setIsEditingBody(true)}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              )}

              {/* Attachments */}
              <div className="mt-4 space-y-3">
                {issue.attachments && issue.attachments.length > 0 && (
                  <AttachmentGallery attachments={issue.attachments} />
                )}
                {/* Admin can add more attachments when editing body */}
                {isEditingBody && canEdit && (
                  <div className="pt-2 border-t">
                    <p className="text-sm font-medium mb-2">Add attachments</p>
                    <AttachmentUpload
                      issueId={issue.id}
                      onFilesChange={(files) => {
                        // Refresh issue data to show new attachments
                        if (files.some((f) => !f.uploading && !f.error)) {
                          fetchIssueData();
                        }
                      }}
                      maxFiles={5}
                    />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="mt-4 flex items-center gap-2">
                <FollowButton
                  issueId={issue.id}
                  isFollowing={issue.isWatching}
                  followersCount={issue.watchersCount}
                  onFollowChange={(isFollowing) => {
                    setIssue((prev) =>
                      prev
                        ? {
                            ...prev,
                            isWatching: isFollowing,
                            watchersCount: isFollowing
                              ? prev.watchersCount + 1
                              : prev.watchersCount - 1,
                          }
                        : prev
                    );
                  }}
                  size="sm"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Helpdesk Ticket Banner */}
      {issue.classification === "helpdesk_ticket" && (
        <div className="flex items-center gap-2 rounded-lg border border-purple-300 bg-purple-50 px-4 py-3 text-sm text-purple-800 dark:border-purple-700 dark:bg-purple-900/20 dark:text-purple-300">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
          Private Helpdesk Ticket — only you and the admin team can see this conversation.
        </div>
      )}

      {/* Admin Actions */}
      {isAdmin && (
        <AdminIssueActions
          issueId={issue.id}
          currentStatus={issue.status}
          currentType={issue.type}
          classification={issue.classification}
          assignedToMemberId={issue.assignedToMemberId}
          isHidden={issue.isHidden}
          isLocked={issue.isLocked}



          onUpdate={(changes) => {
            // Optimistic update: apply changes to issue state immediately
            if (changes) {
              setIssue((prev) => {
                if (!prev) return prev;
                const updated = { ...prev };
                if (changes.status !== undefined) updated.status = changes.status;
                if (changes.type !== undefined) updated.type = changes.type;
                if (changes.assignedToMemberId !== undefined) {
                  updated.assignedToMemberId = changes.assignedToMemberId;
                  // Also update the assignedTo object for the header selector
                  if (changes.assignedToMemberId === null) {
                    updated.assignedTo = null;
                  }
                }
                return updated;
              });
            }
            // Also do a background refetch for full data consistency
            fetchIssueData();
          }}
        />
      )}

      {/* Internal Notes (admin only) */}
      {isAdmin && (
        <InternalNotes issueId={issue.id} />
      )}

      {/* Comments / Helpdesk Conversation */}
      {issue.classification === "helpdesk_ticket" ? (
        <HelpdeskConversation
          issueId={issue.id}
          comments={comments}
          isAdmin={isAdmin}
          currentUserId={user?.id}
          onCommentAdded={(comment) => {
            setComments([...comments, comment]);
            setIssue({ ...issue, commentsCount: issue.commentsCount + 1 });
          }}
          onCommentEdited={(commentId, body, updatedAt) => {
            setComments(
              comments.map((c) =>
                c.id === commentId ? { ...c, body, updatedAt } : c
              )
            );
          }}
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              <span className="font-semibold">{comments.length} Comments</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {comments.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">
                No comments yet. Be the first to comment!
              </p>
            ) : (
              comments.map((comment, idx) => (
                <div key={comment.id}>
                  {idx > 0 && <Separator className="my-4" />}
                  <CommentItem
                    comment={comment}
                    currentUserId={user?.id}
                    onVote={(hasVoted) => handleCommentVote(comment.id, hasVoted)}
                    onEdit={(newBody) => handleEditComment(comment.id, newBody)}
                  />
                </div>
              ))
            )}

            {/* New Comment Form */}
            {!issue.isLocked && (
              <form onSubmit={handleSubmitComment} className="mt-6">
                <Separator className="mb-4" />
                <div className="mb-2">
                  <span className="text-sm font-medium">Add a comment</span>
                </div>
                <VoiceTextarea
                  placeholder="Write a comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  rows={3}
                  onVoiceTranscription={(text) => {
                    setNewComment((prev) => (prev ? `${prev}\n\n${text}` : text));
                  }}
                  voiceDisabled={submittingComment}
                />
                <div className="mt-3">
                  <InlineImageUpload
                    attachments={commentAttachments}
                    onAddAttachment={(attachment) => setCommentAttachments([...commentAttachments, attachment])}
                    onRemoveAttachment={(id) => setCommentAttachments(commentAttachments.filter((a) => a.id !== id))}
                    maxFiles={3}
                    disabled={submittingComment}
                  />
                </div>
                <div className="mt-2 flex justify-end">
                  <Button type="submit" disabled={submittingComment || !newComment.trim()}>
                    {submittingComment ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="mr-2 h-4 w-4" />
                    )}
                    Comment
                  </Button>
                </div>
              </form>
            )}

            {issue.isLocked && (
              <div className="mt-4 rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
                This issue is locked. Comments are disabled.
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function CommentItem({
  comment,
  currentUserId,
  onVote,
  onEdit,
}: {
  comment: Comment;
  currentUserId?: string;
  onVote: (hasVoted: boolean) => void;
  onEdit: (newBody: string) => Promise<void>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editBody, setEditBody] = useState(comment.body);
  const [saving, setSaving] = useState(false);

  const isOwner = currentUserId === comment.user.id;
  const isEdited = comment.updatedAt && new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000;

  const handleSave = async () => {
    if (!editBody.trim() || editBody === comment.body) {
      setIsEditing(false);
      setEditBody(comment.body);
      return;
    }
    setSaving(true);
    try {
      await onEdit(editBody.trim());
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditBody(comment.body);
  };

  const initials = comment.user.name
    ? comment.user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : comment.user.email.slice(0, 2).toUpperCase();

  return (
    <div className="flex gap-3">
      <Avatar className="h-8 w-8">
        <AvatarFallback className="text-xs">{initials}</AvatarFallback>
      </Avatar>
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">
            {comment.user.name || comment.user.email}
          </span>
          {comment.isStaff && (
            <Badge variant="secondary" className="text-[10px] px-1 py-0">
              Staff
            </Badge>
          )}
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
          </span>
          {isEdited && (
            <span className="text-[10px] text-muted-foreground italic">(edited)</span>
          )}
        </div>
        {isEditing ? (
          <div className="mt-1 space-y-2">
            <Textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={3}
              autoFocus
              disabled={saving}
              onKeyDown={(e) => {
                if (e.key === "Escape") handleCancel();
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleSave();
                }
              }}
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={handleSave} disabled={saving || !editBody.trim()} className="h-7">
                {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Check className="mr-1 h-3 w-3" />}
                Save
              </Button>
              <Button size="sm" variant="ghost" onClick={handleCancel} disabled={saving} className="h-7">
                Cancel
              </Button>
              <span className="text-[10px] text-muted-foreground">Cmd+Enter to save</span>
            </div>
          </div>
        ) : (
          <div className="group relative">
            <p className="mt-1 text-sm whitespace-pre-wrap">{comment.body}</p>
            {isOwner && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute -top-1 -right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={() => setIsEditing(true)}
              >
                <Pencil className="h-3 w-3" />
              </Button>
            )}
          </div>
        )}
        {comment.attachments && comment.attachments.length > 0 && (
          <div className="mt-3">
            <AttachmentGallery attachments={comment.attachments} />
          </div>
        )}
        <div className="mt-2">
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-auto py-1 px-2", comment.hasVoted && "text-primary")}
            onClick={() => onVote(comment.hasVoted)}
          >
            <ChevronUp className={cn("h-4 w-4 mr-1", comment.hasVoted && "fill-current")} />
            <span className="text-xs">{comment.votesCount}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

function IssueDetailSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-4">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-6 w-48" />
      </div>
      <Card>
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <Skeleton className="h-20 w-12" />
            <div className="flex-1 space-y-4">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
