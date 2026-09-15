"use client";

import { Loader2, Check, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SaveStatus } from "@/hooks/use-auto-save";

interface SaveStatusIndicatorProps {
  /** Current save status */
  status: SaveStatus;
  /** Additional class names */
  className?: string;
  /** Show text labels (default: true) */
  showLabel?: boolean;
  /** Custom labels */
  labels?: {
    saving?: string;
    saved?: string;
    error?: string;
  };
}

const defaultLabels = {
  saving: "Saving...",
  saved: "Saved",
  error: "Failed to save",
};

export function SaveStatusIndicator({
  status,
  className,
  showLabel = true,
  labels = defaultLabels,
}: SaveStatusIndicatorProps) {
  if (status === "idle") {
    return null;
  }

  const mergedLabels = { ...defaultLabels, ...labels };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 text-xs transition-opacity duration-200",
        status === "saving" && "text-muted-foreground",
        status === "saved" && "text-green-600 dark:text-green-500",
        status === "error" && "text-destructive",
        className
      )}
    >
      {status === "saving" && (
        <>
          <Loader2 className="h-3 w-3 animate-spin" />
          {showLabel && <span>{mergedLabels.saving}</span>}
        </>
      )}

      {status === "saved" && (
        <>
          <Check className="h-3 w-3" />
          {showLabel && <span>{mergedLabels.saved}</span>}
        </>
      )}

      {status === "error" && (
        <>
          <AlertCircle className="h-3 w-3" />
          {showLabel && <span>{mergedLabels.error}</span>}
        </>
      )}
    </div>
  );
}

/**
 * Compact version for tight spaces (icon only)
 */
export function SaveStatusIcon({
  status,
  className,
}: {
  status: SaveStatus;
  className?: string;
}) {
  if (status === "idle") {
    return null;
  }

  return (
    <span className={cn("inline-flex", className)}>
      {status === "saving" && (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
      )}
      {status === "saved" && (
        <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-500" />
      )}
      {status === "error" && (
        <AlertCircle className="h-3.5 w-3.5 text-destructive" />
      )}
    </span>
  );
}

/**
 * Full status bar with background
 */
export function SaveStatusBar({
  status,
  className,
  labels,
}: SaveStatusIndicatorProps) {
  if (status === "idle") {
    return null;
  }

  const mergedLabels = { ...defaultLabels, ...labels };

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm",
        status === "saving" && "bg-muted text-muted-foreground",
        status === "saved" && "bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400",
        status === "error" && "bg-destructive/10 text-destructive",
        className
      )}
    >
      {status === "saving" && (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{mergedLabels.saving}</span>
        </>
      )}

      {status === "saved" && (
        <>
          <Check className="h-4 w-4" />
          <span>{mergedLabels.saved}</span>
        </>
      )}

      {status === "error" && (
        <>
          <AlertCircle className="h-4 w-4" />
          <span>{mergedLabels.error}</span>
        </>
      )}
    </div>
  );
}
