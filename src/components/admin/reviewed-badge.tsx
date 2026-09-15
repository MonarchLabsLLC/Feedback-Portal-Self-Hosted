"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface ReviewedBadgeProps {
  issueId: string;
  isReviewed: boolean;
  onToggle?: (isReviewed: boolean) => void;
}

export function ReviewedBadge({
  issueId,
  isReviewed,
  onToggle,
}: ReviewedBadgeProps) {
  const [reviewed, setReviewed] = useState(isReviewed);
  const [saving, setSaving] = useState(false);

  const handleToggle = async () => {
    if (saving) return;

    const newValue = !reviewed;
    setReviewed(newValue); // Optimistic

    setSaving(true);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isReviewed: newValue }),
      });
      const data = await res.json();
      if (data.success) {
        onToggle?.(newValue);
      } else {
        setReviewed(!newValue); // Revert
      }
    } catch {
      setReviewed(!newValue); // Revert
    } finally {
      setSaving(false);
    }
  };

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            onClick={handleToggle}
            disabled={saving}
            className={cn(
              "group relative flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              reviewed
                ? "border-green-300 bg-green-50 text-green-700 hover:bg-green-100 dark:border-green-700 dark:bg-green-950/40 dark:text-green-400 dark:hover:bg-green-950/60"
                : "border-muted-foreground/20 bg-muted/30 text-muted-foreground hover:bg-muted/50 hover:border-muted-foreground/30"
            )}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : reviewed ? (
              <CheckCircle2 className="h-3.5 w-3.5 fill-green-500 text-white dark:fill-green-600" />
            ) : (
              <Circle className="h-3.5 w-3.5" />
            )}
            <span>{reviewed ? "Reviewed" : "Not Reviewed"}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {reviewed
            ? "This ticket has been reviewed by the staff team. Click to mark as unreviewed."
            : "This ticket has not been reviewed yet. Click to mark as reviewed."}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
