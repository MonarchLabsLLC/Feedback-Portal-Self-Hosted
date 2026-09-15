"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Users,
  Loader2,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useTeamMembers, useMyTeamIdentity, type TeamMemberItem } from "@/hooks/use-team-members";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";

export default function TeamManagementPage() {
  const { user } = useAuth();
  const canConfigure = user?.role === "admin" || user?.role === "superadmin";
  const { members, loading, refetch } = useTeamMembers();
  const { myMemberId, setMyMemberId } = useMyTeamIdentity();
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setAdding(true);
    try {
      const res = await fetch("/api/admin/team-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Added ${data.data.name}`);
        setNewName("");
        refetch();
      } else {
        toast.error(data.error);
      }
    } catch {
      toast.error("Failed to add team member");
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (member: TeamMemberItem) => {
    if (!confirm(`Remove ${member.name} from the team? All their issue assignments will be cleared.`)) return;

    setDeletingId(member.id);
    try {
      const res = await fetch(`/api/admin/team-members/${member.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (data.success) {
        toast.success(`Removed ${member.name}`);
        if (myMemberId === member.id) {
          setMyMemberId(null);
        }
        refetch();
      } else {
        toast.error(data.error);
      }
    } catch {
      toast.error("Failed to remove team member");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/admin">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Team Members</h1>
          <p className="text-muted-foreground">
            Manage your team and assign issues to members.
          </p>
        </div>
      </div>

      {/* Who Am I */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <UserCheck className="h-4 w-4" />
            Who Are You?
          </CardTitle>
          <CardDescription>
            Select your identity so &ldquo;Assigned to me&rdquo; filters work correctly.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {members
                .filter((m) => m.isActive)
                .map((member) => (
                  <button
                    key={member.id}
                    onClick={() => setMyMemberId(member.id === myMemberId ? null : member.id)}
                    className={cn(
                      "rounded-full px-4 py-2 text-sm font-medium transition-colors border",
                      member.id === myMemberId
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted text-foreground border-transparent hover:bg-accent"
                    )}
                  >
                    {member.name}
                  </button>
                ))}
              {members.filter((m) => m.isActive).length === 0 && (
                <p className="text-sm text-muted-foreground">No active team members yet.</p>
              )}
            </div>
          )}
          {myMemberId && (
            <p className="mt-3 text-sm text-muted-foreground">
              You are <strong>{members.find((m) => m.id === myMemberId)?.name}</strong>. The &ldquo;Assigned to me&rdquo; filter will show issues assigned to you.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Team Members List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4" />
            Team Members ({members.filter((m) => m.isActive).length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-10 bg-muted rounded animate-pulse" />
              ))}
            </div>
          ) : (
            <>
              {members
                .filter((m) => m.isActive)
                .map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg border px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-bold">
                        {member.name[0]}
                      </div>
                      <span className="font-medium">{member.name}</span>
                      {member.id === myMemberId && (
                        <Badge variant="secondary" className="text-xs">You</Badge>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDelete(member)}
                      disabled={!canConfigure || deletingId === member.id}
                      aria-label={`Remove ${member.name}`}
                    >
                      {deletingId === member.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                ))}

              {/* Add new member */}
              <form onSubmit={handleAdd} className="flex items-center gap-2 pt-2">
                <Input
                  placeholder="New member name..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1"
                  disabled={!canConfigure}
                />
                <Button type="submit" size="sm" disabled={!canConfigure || adding || !newName.trim()}>
                  {adding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Add
                </Button>
              </form>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
