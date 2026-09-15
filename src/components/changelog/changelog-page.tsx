"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { startOfWeek } from "date-fns";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, ScrollText } from "lucide-react";
import { ChangelogWeekSection } from "./changelog-week-section";
import { IssuePreviewDialog } from "./issue-preview-dialog";
import type {
  ChangelogEntryWithDetails,
  ChangelogWeekGroup,
  ChangelogListData,
} from "@/types";

type AppOption = {
  id: string;
  slug: string;
  displayName: string;
};

function groupByWeek(entries: ChangelogEntryWithDetails[]): ChangelogWeekGroup[] {
  const groups = new Map<string, ChangelogEntryWithDetails[]>();

  for (const entry of entries) {
    const monday = startOfWeek(new Date(entry.shippedAt), { weekStartsOn: 1 });
    const key = monday.toISOString();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => new Date(b).getTime() - new Date(a).getTime())
    .map(([weekStart, weekEntries]) => ({
      weekStart,
      weekLabel: weekStart,
      entries: weekEntries,
    }));
}

export function ChangelogPage() {
  const [entries, setEntries] = useState<ChangelogEntryWithDetails[]>([]);
  const [apps, setApps] = useState<AppOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>("all");
  const [appId, setAppId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [previewIssueId, setPreviewIssueId] = useState<string | null>(null);
  const [previewCloseoutNote, setPreviewCloseoutNote] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Fetch apps list on mount
  useEffect(() => {
    fetch("/api/apps")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setApps(data.data);
        }
      })
      .catch(console.error);
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchChangelog = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== "all") params.set("category", category);
      if (appId !== "all") params.set("appId", appId);
      if (debouncedSearch) params.set("search", debouncedSearch);
      params.set("limit", "200");

      const res = await fetch(`/api/changelog?${params}`);
      const data: { success: boolean; data: ChangelogListData } = await res.json();
      if (data.success) {
        setEntries(data.data.entries);
      }
    } catch (err) {
      console.error("Failed to fetch changelog:", err);
    } finally {
      setLoading(false);
    }
  }, [category, appId, debouncedSearch]);

  useEffect(() => {
    fetchChangelog();
  }, [fetchChangelog]);

  const weekGroups = useMemo(() => groupByWeek(entries), [entries]);

  const handleViewIssue = (issueId: string) => {
    // Find the entry to pass the closeout note to the dialog
    const entry = entries.find((e) => e.issueId === issueId);
    setPreviewIssueId(issueId);
    setPreviewCloseoutNote(entry?.adminCloseoutNote ?? null);
    setPreviewOpen(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-2">
          <ScrollText className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Changelog</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Recent updates, fixes, and improvements across the platform.
        </p>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search changelog..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {/* App filter */}
          <Select value={appId} onValueChange={setAppId}>
            <SelectTrigger className="w-[160px] h-9 text-xs">
              <SelectValue placeholder="All Apps" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Apps</SelectItem>
              {apps.map((app) => (
                <SelectItem key={app.id} value={app.id}>
                  {app.displayName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs value={category} onValueChange={setCategory}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="bug_fix">Bug Fixes</TabsTrigger>
            <TabsTrigger value="new_feature">New</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : weekGroups.length === 0 ? (
        <div className="rounded-lg border border-dashed py-12 text-center">
          <ScrollText className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-2 text-sm text-muted-foreground">
            {debouncedSearch || appId !== "all"
              ? "No changelog entries match your filters."
              : "No updates yet. Check back soon!"}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {weekGroups.map((week) => (
            <ChangelogWeekSection
              key={week.weekStart}
              week={week}
              onViewIssue={handleViewIssue}
            />
          ))}
        </div>
      )}

      {/* Issue Preview Modal */}
      <IssuePreviewDialog
        issueId={previewIssueId}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        adminCloseoutNote={previewCloseoutNote}
      />
    </div>
  );
}
