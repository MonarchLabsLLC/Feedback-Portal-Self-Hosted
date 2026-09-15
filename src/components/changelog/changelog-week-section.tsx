"use client";

import { format, endOfWeek } from "date-fns";
import { ChangelogEntryCard } from "./changelog-entry-card";
import type { ChangelogWeekGroup } from "@/types";

interface ChangelogWeekSectionProps {
  week: ChangelogWeekGroup;
  onViewIssue: (issueId: string) => void;
}

export function ChangelogWeekSection({ week, onViewIssue }: ChangelogWeekSectionProps) {
  const monday = new Date(week.weekStart);
  const sunday = endOfWeek(monday, { weekStartsOn: 1 });

  const dateRange =
    monday.getMonth() === sunday.getMonth()
      ? `${format(monday, "MMM d")} – ${format(sunday, "d, yyyy")}`
      : `${format(monday, "MMM d")} – ${format(sunday, "MMM d, yyyy")}`;

  return (
    <section>
      <div className="mb-3 flex items-baseline gap-3">
        <h3 className="text-sm font-semibold text-foreground">
          Week of {format(monday, "MMM d, yyyy")}
        </h3>
        <span className="text-xs text-muted-foreground">{dateRange}</span>
      </div>
      <div className="space-y-2">
        {week.entries.map((entry) => (
          <ChangelogEntryCard
            key={entry.id}
            entry={entry}
            onViewIssue={onViewIssue}
          />
        ))}
      </div>
    </section>
  );
}
