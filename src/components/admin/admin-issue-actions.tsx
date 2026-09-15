"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Shield,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  GitMerge,
  Loader2,
  Sparkles,
  ExternalLink,
  Headphones,
  Globe,
  UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTeamMembers } from "@/hooks/use-team-members";
import type { IssueStatus, IssueType, IssueClassification, AttachmentInfo } from "@/types";

const statusOptions: { value: IssueStatus; label: string; color: string }[] = [
  { value: "open", label: "Open", color: "bg-gray-500" },
  { value: "investigating", label: "Investigating", color: "bg-yellow-500" },
  { value: "planned", label: "Planned", color: "bg-purple-500" },
  { value: "in_progress", label: "In Progress", color: "bg-blue-500" },
  { value: "back_burner", label: "Back Burner", color: "bg-amber-500" },
  { value: "shipped", label: "Shipped", color: "bg-green-500" },
  { value: "wont_fix", label: "Won't Fix", color: "bg-gray-400" },
];

const typeOptions: { value: IssueType; label: string; color: string }[] = [
  { value: "feature", label: "Feature", color: "bg-blue-500" },
  { value: "bug", label: "Bug", color: "bg-orange-500" },
  { value: "critical", label: "Mission Critical", color: "bg-red-500" },
];

interface AdminIssueActionsProps {
  issueId: string;
  currentStatus: IssueStatus;
  currentType: IssueType;
  classification?: IssueClassification;
  assignedToMemberId?: string | null;
  isHidden: boolean;
  isLocked: boolean;


  onUpdate: (changes?: Partial<{ status: IssueStatus; type: IssueType; assignedToMemberId: string | null }>) => void;
}

export function AdminIssueActions({
  issueId,
  currentStatus,
  currentType,
  classification = "public_ticket",
  assignedToMemberId = null,
  isHidden,
  isLocked,



  onUpdate,
}: AdminIssueActionsProps) {
  const [status, setStatus] = useState(currentStatus);
  const [issueType, setIssueType] = useState(currentType);
  const [assignee, setAssignee] = useState(assignedToMemberId);
  const [saving, setSaving] = useState(false);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [duplicateId, setDuplicateId] = useState("");
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [classifyDialogOpen, setClassifyDialogOpen] = useState(false);

  const { activeMembers } = useTeamMembers();

  const handleStatusChange = async (newStatus: IssueStatus) => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      const data = await res.json();
      if (data.success) {
        setStatus(newStatus);
        onUpdate({ status: newStatus });
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to update status");
    } finally {
      setSaving(false);
    }
  };

  const handleTypeChange = async (newType: IssueType) => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: newType }),
      });

      const data = await res.json();
      if (data.success) {
        setIssueType(newType);
        onUpdate({ type: newType });
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to update type");
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (memberId: string | null) => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToMemberId: memberId }),
      });

      const data = await res.json();
      if (data.success) {
        setAssignee(memberId);
        onUpdate({ assignedToMemberId: memberId });
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to assign issue");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHidden = async () => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isHidden: !isHidden }),
      });

      const data = await res.json();
      if (data.success) {
        onUpdate();
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to toggle visibility");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLocked = async () => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isLocked: !isLocked }),
      });

      const data = await res.json();
      if (data.success) {
        onUpdate();
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to toggle lock");
    } finally {
      setSaving(false);
    }
  };

  const handleMerge = async () => {
    if (!duplicateId.trim()) {
      setError("Please enter a duplicate issue ID");
      return;
    }

    setMerging(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateIssueId: duplicateId.trim() }),
      });

      const data = await res.json();
      if (data.success) {
        setMergeDialogOpen(false);
        setDuplicateId("");
        onUpdate();
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to merge issues");
    } finally {
      setMerging(false);
    }
  };

  const handleClassify = async (newClassification: IssueClassification) => {
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classification: newClassification }),
      });

      const data = await res.json();
      if (data.success) {
        setClassifyDialogOpen(false);
        onUpdate();
      } else {
        setError(data.error);
      }
    } catch {
      setError("Failed to classify issue");
    } finally {
      setSaving(false);
    }
  };

  const isHelpdesk = classification === "helpdesk_ticket";

  return (
    <Card className="border-orange-500/30 bg-orange-50/50 dark:bg-orange-950/20">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Shield className="h-4 w-4 text-orange-500" />
          Admin Actions
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Status Pipeline */}
        <div className="space-y-2">
          <Label className="text-xs">Status</Label>
          <div className="flex flex-wrap gap-1">
            {statusOptions.map((option, i) => {
              const isActive = status === option.value;
              const activeIndex = statusOptions.findIndex(
                (o) => o.value === status
              );
              const isPassed = activeIndex >= 0 && i < activeIndex;

              return (
                <button
                  key={option.value}
                  onClick={() => handleStatusChange(option.value)}
                  disabled={saving}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : isPassed
                        ? "border-primary/30 bg-primary/10 text-primary/70"
                        : "border-border bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <div className={cn("h-1.5 w-1.5 rounded-full", option.color)} />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Type */}
        <div className="space-y-2">
          <Label className="text-xs">Type</Label>
          <div className="flex gap-1">
            {typeOptions.map((option) => {
              const isActive = issueType === option.value;

              return (
                <button
                  key={option.value}
                  onClick={() => handleTypeChange(option.value)}
                  disabled={saving}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-border bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <div className={cn("h-1.5 w-1.5 rounded-full", option.color)} />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Assign To */}
        <div className="space-y-2">
          <Label className="text-xs flex items-center gap-1.5">
            <UserPlus className="h-3 w-3" />
            Assigned To
          </Label>
          <Select
            value={assignee || "unassigned"}
            onValueChange={(v) => handleAssign(v === "unassigned" ? null : v)}
            disabled={saving}
          >
            <SelectTrigger className="w-full">
              <SelectValue>
                <span className="text-sm">
                  {assignee
                    ? activeMembers.find((m) => m.id === assignee)?.name || "Unknown"
                    : "Unassigned"}
                </span>
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {activeMembers.map((member) => (
                <SelectItem key={member.id} value={member.id}>
                  {member.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2">
          <Button
            variant={isHidden ? "default" : "outline"}
            size="sm"
            onClick={handleToggleHidden}
            disabled={saving}
            className="h-8"
          >
            {saving ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : isHidden ? (
              <Eye className="mr-1 h-3 w-3" />
            ) : (
              <EyeOff className="mr-1 h-3 w-3" />
            )}
            {isHidden ? "Unhide" : "Hide"}
          </Button>

          <Button
            variant={isLocked ? "default" : "outline"}
            size="sm"
            onClick={handleToggleLocked}
            disabled={saving}
            className="h-8"
          >
            {saving ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : isLocked ? (
              <Unlock className="mr-1 h-3 w-3" />
            ) : (
              <Lock className="mr-1 h-3 w-3" />
            )}
            {isLocked ? "Unlock" : "Lock"}
          </Button>

          <Dialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="h-8">
                <GitMerge className="mr-1 h-3 w-3" />
                Merge
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Merge Duplicate Issue</DialogTitle>
                <DialogDescription>
                  Enter the ID of the duplicate issue to merge into this one.
                  Votes and watchers will be transferred.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="duplicateId">Duplicate Issue ID</Label>
                  <Input
                    id="duplicateId"
                    placeholder="e.g., clxxx..."
                    value={duplicateId}
                    onChange={(e) => setDuplicateId(e.target.value)}
                  />
                </div>
                {error && (
                  <p className="text-sm text-destructive">{error}</p>
                )}
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setMergeDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button onClick={handleMerge} disabled={merging}>
                  {merging && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Merge
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Classify as Helpdesk / Public */}
          {isHelpdesk ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleClassify("public_ticket")}
              disabled={saving}
              className="h-8"
            >
              {saving ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Globe className="mr-1 h-3 w-3" />
              )}
              Make Public
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setClassifyDialogOpen(true)}
              disabled={saving}
              className="h-8"
            >
              {saving ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : (
                <Headphones className="mr-1 h-3 w-3" />
              )}
              Helpdesk
            </Button>
          )}

          {/* Classify Confirmation Dialog */}
          <AlertDialog open={classifyDialogOpen} onOpenChange={setClassifyDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Classify as Helpdesk Ticket?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will hide the ticket from other users and convert it to a private helpdesk conversation. Only the creator and admin team will be able to see it.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => handleClassify("helpdesk_ticket")}>
                  Classify as Helpdesk
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>


        {error && !mergeDialogOpen && (
          <p className="text-xs text-destructive">{error}</p>
        )}
      </CardContent>
    </Card>
  );
}
