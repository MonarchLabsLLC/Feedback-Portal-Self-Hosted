"use client";

import { useState, useEffect, useCallback } from "react";
import { useFeedbackAgentRefresh } from "@/hooks/use-feedback-agent-refresh";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Check,
  Pencil,
  StickyNote,
  Send,
  Loader2,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface InternalNote {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  };
}

interface InternalNotesProps {
  issueId: string;
}

export function InternalNotes({ issueId }: InternalNotesProps) {
  const [notes, setNotes] = useState<InternalNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [newNote, setNewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const { user } = useAuth();

  const fetchNotes = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/issues/${issueId}/notes`);
      const data = await res.json();
      if (data.success) {
        setNotes(data.data);
      }
    } catch (error) {
      console.error("Failed to fetch internal notes:", error);
    } finally {
      setLoading(false);
    }
  }, [issueId]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);
  useFeedbackAgentRefresh("issue", fetchNotes);

  const handleSubmit = async () => {
    if (!newNote.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: newNote.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setNotes((prev) => [...prev, data.data]);
        setNewNote("");
      }
    } catch (error) {
      console.error("Failed to create internal note:", error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditNote = async (noteId: string) => {
    if (!editBody.trim()) return;
    setEditSaving(true);
    try {
      const res = await fetch(`/api/admin/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: editBody.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === noteId ? { ...n, body: data.data.body, updatedAt: data.data.updatedAt } : n
          )
        );
        setEditingNoteId(null);
        toast.success("Note updated");
      } else {
        toast.error(data.error || "Failed to update note");
      }
    } catch {
      toast.error("Failed to update note");
    } finally {
      setEditSaving(false);
    }
  };

  const startEditing = (note: InternalNote) => {
    setEditingNoteId(note.id);
    setEditBody(note.body);
  };

  const cancelEditing = () => {
    setEditingNoteId(null);
    setEditBody("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <Card className="border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <StickyNote className="h-4 w-4 text-amber-600" />
          Internal Notes
          <span className="text-xs font-normal text-muted-foreground">
            (Admin only — not visible to users)
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Notes list */}
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            No internal notes yet. Add a note below.
          </p>
        ) : (
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {notes.map((note) => {
              const isNoteOwner = user?.id === note.user.id;
              const isNoteEdited = new Date(note.updatedAt).getTime() - new Date(note.createdAt).getTime() > 1000;
              const isEditingThis = editingNoteId === note.id;

              return (
                <div
                  key={note.id}
                  className="group/note rounded-lg border border-amber-200/50 bg-white/60 p-3 dark:border-amber-800/30 dark:bg-amber-950/30"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    {note.user.avatarUrl ? (
                      <img
                        src={note.user.avatarUrl}
                        alt=""
                        className="h-5 w-5 rounded-full"
                      />
                    ) : (
                      <div className="h-5 w-5 rounded-full bg-amber-200 dark:bg-amber-800 flex items-center justify-center text-[10px] font-medium">
                        {(note.user.name || note.user.email)[0].toUpperCase()}
                      </div>
                    )}
                    <span className="text-xs font-medium">
                      {note.user.name || note.user.email}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatDistanceToNow(new Date(note.createdAt), { addSuffix: true })}
                    </span>
                    {isNoteEdited && (
                      <span className="text-[10px] text-muted-foreground italic">(edited)</span>
                    )}
                    {isNoteOwner && !isEditingThis && (
                      <button
                        onClick={() => startEditing(note)}
                        className="ml-auto text-muted-foreground hover:text-foreground transition-opacity opacity-0 group-hover/note:opacity-100"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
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
                        className="resize-none bg-white dark:bg-background text-sm"
                        onKeyDown={(e) => {
                          if (e.key === "Escape") cancelEditing();
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                            e.preventDefault();
                            handleEditNote(note.id);
                          }
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <Button size="sm" onClick={() => handleEditNote(note.id)} disabled={editSaving || !editBody.trim()} className="h-6 text-xs">
                          {editSaving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Check className="mr-1 h-3 w-3" />}
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={cancelEditing} disabled={editSaving} className="h-6 text-xs">
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm whitespace-pre-wrap">{note.body}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* New note input */}
        <div className="space-y-2">
          <Textarea
            placeholder="Add an internal note..."
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            className="resize-none bg-white dark:bg-background"
          />
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-muted-foreground">
              Cmd+Enter to submit
            </span>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={!newNote.trim() || submitting}
              className="h-7"
            >
              {submitting ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Send className="mr-1 h-3 w-3" />
              )}
              Add Note
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
