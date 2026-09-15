"use client";

import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  Bug,
  Lightbulb,
  FileText,
  ShieldCheck,
} from "lucide-react";
import type { ChangelogEntryWithDetails } from "@/types";

const categoryConfig = {
  bug_fix: {
    label: "Bug Fix",
    color: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400",
    icon: Bug,
  },
  new_feature: {
    label: "New",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    icon: Lightbulb,
  },
};

interface ChangelogEntryCardProps {
  entry: ChangelogEntryWithDetails;
  onViewIssue: (issueId: string) => void;
}

export function ChangelogEntryCard({ entry, onViewIssue }: ChangelogEntryCardProps) {
  const config = categoryConfig[entry.category];
  const Icon = entry.category === "bug_fix"
    ? entry.issue.type === "critical" ? AlertTriangle : Bug
    : Lightbulb;
  const shippedDate = format(new Date(entry.shippedAt), "MMM d, yyyy");

  return (
    <div className="group flex gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50">
      {/* Category icon */}
      <div className="flex-shrink-0 pt-0.5">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full ${
            entry.category === "bug_fix"
              ? "bg-orange-100 dark:bg-orange-900/30"
              : "bg-blue-100 dark:bg-blue-900/30"
          }`}
        >
          <Icon
            className={`h-4 w-4 ${
              entry.category === "bug_fix"
                ? entry.issue.type === "critical"
                  ? "text-red-600 dark:text-red-400"
                  : "text-orange-600 dark:text-orange-400"
                : "text-blue-600 dark:text-blue-400"
            }`}
          />
        </div>
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className={config.color}>
              {entry.issue.type === "critical" ? "Critical Fix" : config.label}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {entry.app.displayName}
            </span>
            <span className="text-xs text-muted-foreground">
              {shippedDate}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 flex-shrink-0 p-0 opacity-0 transition-opacity group-hover:opacity-100"
            onClick={() => onViewIssue(entry.issueId)}
            title="View original ticket"
          >
            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        </div>

        <h4 className="text-sm font-semibold leading-tight">{entry.title}</h4>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {entry.narrative}
        </p>

        {/* Admin closeout note */}
        {entry.adminCloseoutNote && (
          <div className="mt-2 flex items-start gap-1.5 rounded-md bg-muted/50 px-2.5 py-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-green-600 dark:text-green-400" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground/80">Resolution: </span>
              {entry.adminCloseoutNote}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
