"use client";

import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UserCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTeamMembers } from "@/hooks/use-team-members";
import { useViewMode } from "@/components/providers/view-mode-provider";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";

interface AssigneeSelectorProps {
  issueId: string;
  assignedTo?: { id: string; name: string } | null;
  /** Compact mode for cards (smaller text, no icon) */
  compact?: boolean;
  onAssignmentChange?: (assignedTo: { id: string; name: string } | null) => void;
}

export function AssigneeSelector({
  issueId,
  assignedTo,
  compact = false,
  onAssignmentChange,
}: AssigneeSelectorProps) {
  const { user } = useAuth();
  const { isAdminView } = useViewMode();
  const { activeMembers } = useTeamMembers();
  const [updating, setUpdating] = useState(false);

  const hasAdminRole =
    user?.role === "admin" ||
    user?.role === "superadmin" ||
    user?.role === "support";
  const isAdmin = hasAdminRole && isAdminView;

  // Non-admin: just show name if assigned
  if (!isAdmin) {
    if (!assignedTo) return null;
    return (
      <span className={cn(
        "inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary",
        compact ? "text-[10px]" : "text-xs"
      )}>
        {assignedTo.name}
      </span>
    );
  }

  const handleChange = async (value: string) => {
    const memberId = value === "unassigned" ? null : value;
    setUpdating(true);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToMemberId: memberId }),
      });
      const data = await res.json();
      if (data.success) {
        const newAssignee = memberId
          ? activeMembers.find((m) => m.id === memberId) || null
          : null;
        onAssignmentChange?.(newAssignee ? { id: newAssignee.id, name: newAssignee.name } : null);
      } else {
        toast.error(data.error || "Failed to update assignment");
      }
    } catch {
      toast.error("Failed to update assignment");
    } finally {
      setUpdating(false);
    }
  };

  return (
    <Select
      value={assignedTo?.id || "unassigned"}
      onValueChange={handleChange}
      disabled={updating}
    >
      <SelectTrigger
        className={cn(
          "border-none shadow-none bg-transparent p-0 h-auto focus:ring-0 gap-1",
          compact ? "text-[10px] w-auto max-w-[100px]" : "text-xs w-auto max-w-[140px]"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <UserCircle className={cn("shrink-0 text-muted-foreground", compact ? "h-3 w-3" : "h-3.5 w-3.5")} />
        <SelectValue placeholder="Unassigned" />
      </SelectTrigger>
      <SelectContent onClick={(e) => e.stopPropagation()}>
        <SelectItem value="unassigned">Unassigned</SelectItem>
        {activeMembers.map((member) => (
          <SelectItem key={member.id} value={member.id}>
            {member.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
