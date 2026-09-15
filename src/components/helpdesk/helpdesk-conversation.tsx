"use client";

import { useState } from "react";
import { useOptionalFeatures } from "@/hooks/useOptionalFeatures";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Check, Loader2, Pencil, Send, Headphones, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

interface HelpdeskComment {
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
  attachments: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  }[];
}

interface HelpdeskConversationProps {
  issueId: string;
  comments: HelpdeskComment[];
  isAdmin: boolean;
  currentUserId?: string;
  onCommentAdded: (comment: HelpdeskComment) => void;
  onCommentEdited?: (commentId: string, body: string, updatedAt: Date) => void;
}

export function HelpdeskConversation({
  issueId,
  comments,
  isAdmin,
  currentUserId,
  onCommentAdded,
  onCommentEdited,
}: HelpdeskConversationProps) {
  const features = useOptionalFeatures();
  const [replyText, setReplyText] = useState("");
  const [sendEmail, setSendEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  const handleEditComment = async (commentId: string) => {
    if (!editBody.trim()) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: editBody.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        onCommentEdited?.(commentId, data.data.body, data.data.updatedAt);
        setEditingCommentId(null);
        toast.success("Message updated");
      } else {
        toast.error(data.error || "Failed to update message");
      }
    } catch {
      toast.error("Failed to update message");
    } finally {
      setEditSaving(false);
    }
  };

  const handleAdminReply = async () => {
    if (!replyText.trim() || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}/helpdesk-reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyText, sendEmail: sendEmail && features.email }),
      });
      const data = await res.json();

      if (data.success) {
        // Refetch to get full comment data; add placeholder for now
        onCommentAdded({
          id: data.data.id,
          body: replyText,
          isStaff: true,
          isHelpdeskReply: true,
          createdAt: new Date(),
          votesCount: 0,
          hasVoted: false,
          user: {
            id: currentUserId || "",
            name: "You (Staff)",
            email: "",
            role: "admin",
          },
          attachments: [],
        });
        setReplyText("");
        setSendEmail(false);
        toast.success("Reply sent");
      } else {
        toast.error(data.error || "Failed to send reply");
      }
    } catch {
      toast.error("Failed to send reply");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCustomerReply = async () => {
    if (!replyText.trim() || submitting) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyText }),
      });
      const data = await res.json();

      if (data.success) {
        onCommentAdded({ ...data.data, attachments: [] });
        setReplyText("");
        toast.success("Reply sent");
      } else {
        toast.error(data.error || "Failed to send reply");
      }
    } catch {
      toast.error("Failed to send reply");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Headphones className="h-5 w-5" />
          <span className="font-semibold">Helpdesk Conversation</span>
          <Badge variant="secondary" className="text-xs">
            {comments.length} {comments.length === 1 ? "message" : "messages"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-1">
        {/* Messages */}
        {comments.length === 0 ? (
          <p className="text-center text-muted-foreground py-4">
            No messages yet. {isAdmin ? "Send a reply to the customer." : "An admin will respond to your ticket shortly."}
          </p>
        ) : (
          <div className="space-y-3">
            {comments.map((comment) => {
              const isStaffMessage = comment.isStaff;
              const isOwner = currentUserId === comment.user.id;
              const isEdited = comment.updatedAt && new Date(comment.updatedAt).getTime() - new Date(comment.createdAt).getTime() > 1000;
              const isEditingThis = editingCommentId === comment.id;
              const initials = comment.user.name
                ? comment.user.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
                : comment.user.email.slice(0, 2).toUpperCase();

              return (
                <div
                  key={comment.id}
                  className={cn(
                    "group/msg flex gap-3",
                    isStaffMessage && "flex-row-reverse"
                  )}
                >
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarFallback className={cn(
                      "text-xs",
                      isStaffMessage && "bg-primary text-primary-foreground"
                    )}>
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div
                    className={cn(
                      "max-w-[75%] rounded-lg px-3 py-2 relative",
                      isStaffMessage
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                    )}
                  >
                    <div className={cn(
                      "flex items-center gap-2 mb-1",
                      isStaffMessage && "justify-end"
                    )}>
                      <span className={cn(
                        "text-xs font-medium",
                        isStaffMessage ? "text-primary-foreground/80" : "text-muted-foreground"
                      )}>
                        {comment.user.name || comment.user.email}
                      </span>
                      {isStaffMessage && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1 py-0 bg-primary-foreground/20 text-primary-foreground"
                        >
                          Staff
                        </Badge>
                      )}
                    </div>
                    {isEditingThis ? (
                      <div className="space-y-2">
                        <Textarea
                          value={editBody}
                          onChange={(e) => setEditBody(e.target.value)}
                          rows={2}
                          autoFocus
                          disabled={editSaving}
                          className="resize-none text-sm text-foreground"
                          onKeyDown={(e) => {
                            if (e.key === "Escape") { setEditingCommentId(null); }
                            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                              e.preventDefault();
                              handleEditComment(comment.id);
                            }
                          }}
                        />
                        <div className="flex items-center gap-2">
                          <Button size="sm" variant="secondary" onClick={() => handleEditComment(comment.id)} disabled={editSaving || !editBody.trim()} className="h-6 text-xs">
                            {editSaving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Check className="mr-1 h-3 w-3" />}
                            Save
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingCommentId(null)} disabled={editSaving} className="h-6 text-xs text-inherit hover:text-inherit/80">
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-sm whitespace-pre-wrap">{comment.body}</p>
                        {isOwner && (
                          <button
                            onClick={() => { setEditingCommentId(comment.id); setEditBody(comment.body); }}
                            className={cn(
                              "absolute top-2 opacity-0 group-hover/msg:opacity-100 transition-opacity",
                              isStaffMessage ? "left-2" : "right-2"
                            )}
                          >
                            <Pencil className={cn(
                              "h-3 w-3",
                              isStaffMessage ? "text-primary-foreground/60 hover:text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                            )} />
                          </button>
                        )}
                      </>
                    )}
                    <span className={cn(
                      "text-[10px] mt-1 flex items-center gap-1",
                      isStaffMessage ? "text-primary-foreground/60 justify-end" : "text-muted-foreground"
                    )}>
                      {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                      {isEdited && <span className="italic">(edited)</span>}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Reply Form */}
        <div className="border-t pt-4 mt-4">
          <Textarea
            placeholder={isAdmin ? "Type your reply to the customer..." : "Type your reply..."}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            rows={3}
            disabled={submitting}
          />
          <div className="mt-2 flex items-center justify-between">
            <div>
              {isAdmin && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="sendEmail"
                    checked={sendEmail}
                    onCheckedChange={(checked) => setSendEmail(checked === true)}
                    disabled={submitting || !features.email}
                  />
                  <label
                    htmlFor="sendEmail"
                    className="text-sm text-muted-foreground cursor-pointer"
                  >
                    {features.email ? "Also send email to customer" : "Email unavailable · configure Resend"}
                  </label>
                </div>
              )}
            </div>
            <Button
              onClick={isAdmin ? handleAdminReply : handleCustomerReply}
              disabled={submitting || !replyText.trim()}
              size="sm"
            >
              {submitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {isAdmin ? "Send to Customer" : "Reply"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
