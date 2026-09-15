"use client";

import { useEffect, useState, useCallback } from "react";
import { useFeedbackAgentRefresh } from "@/hooks/use-feedback-agent-refresh";
import Link from "next/link";
import { format, formatDistanceToNow, subDays, startOfDay, startOfToday, startOfYesterday, endOfYesterday } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import {
  ArrowLeft,
  Search,
  MoreHorizontal,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Rocket,
  ExternalLink,
  ChevronUp,
  MessageSquare,
  AlertTriangle,
  Bug,
  Lightbulb,
  Loader2,
  LayoutGrid,
  TableIcon,
  Globe,
  Headphones,
  CheckCircle2,
  Circle,
  CalendarIcon,
  X,
  UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { KanbanBoard } from "@/components/admin/kanban";
import { useKanbanState } from "@/hooks/use-kanban-state";
import { useTeamMembers, useMyTeamIdentity } from "@/hooks/use-team-members";
import type { IssueStatus, IssueType, IssueListItem } from "@/types";

type ViewMode = "table" | "kanban";
type ReviewedFilter = "all" | "unreviewed" | "reviewed";
type DatePreset = "all" | "today" | "yesterday" | "7days" | "30days" | "custom";

const typeConfig = {
  critical: { icon: AlertTriangle, label: "Critical", color: "text-red-500" },
  bug: { icon: Bug, label: "Bug", color: "text-orange-500" },
  feature: { icon: Lightbulb, label: "Feature", color: "text-blue-500" },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  open: { label: "Open", color: "bg-gray-500" },
  investigating: { label: "Investigating", color: "bg-yellow-500" },
  planned: { label: "Planned", color: "bg-purple-500" },
  in_progress: { label: "In Progress", color: "bg-blue-500" },
  back_burner: { label: "Back Burner", color: "bg-amber-500" },
  shipped: { label: "Shipped", color: "bg-green-500" },
  wont_fix: { label: "Won't Fix", color: "bg-gray-400" },
};

type ClassificationTab = "public_ticket" | "helpdesk_ticket";

function getDateRange(preset: DatePreset): { from?: Date; to?: Date } {
  switch (preset) {
    case "today":
      return { from: startOfToday() };
    case "yesterday":
      return { from: startOfYesterday(), to: endOfYesterday() };
    case "7days":
      return { from: startOfDay(subDays(new Date(), 7)) };
    case "30days":
      return { from: startOfDay(subDays(new Date(), 30)) };
    default:
      return {};
  }
}

export default function AdminIssuesPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [classificationTab, setClassificationTab] = useState<ClassificationTab>("public_ticket");
  const [issues, setIssues] = useState<IssueListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [reviewedFilter, setReviewedFilter] = useState<ReviewedFilter>("all");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customDateFrom, setCustomDateFrom] = useState<Date | undefined>();
  const [customDateTo, setCustomDateTo] = useState<Date | undefined>();
  const [assignedFilter, setAssignedFilter] = useState<string>("all");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Team members
  const { activeMembers } = useTeamMembers();
  const { myMemberId } = useMyTeamIdentity();

  // Kanban state - only active when in kanban view
  const kanbanState = useKanbanState({
    enabled: viewMode === "kanban",
    classificationFilter: classificationTab,
  });

  const fetchIssues = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (reviewedFilter === "reviewed") params.set("reviewed", "true");
      if (reviewedFilter === "unreviewed") params.set("reviewed", "false");

      // Date filter
      const dateRange = datePreset === "custom"
        ? { from: customDateFrom, to: customDateTo }
        : getDateRange(datePreset);
      if (dateRange.from) params.set("dateFrom", format(dateRange.from, "yyyy-MM-dd"));
      if (dateRange.to) params.set("dateTo", format(dateRange.to, "yyyy-MM-dd"));

      // Assignment filter
      if (assignedFilter === "me" && myMemberId) {
        params.set("assignedTo", myMemberId);
      } else if (assignedFilter === "unassigned") {
        params.set("assignedTo", "unassigned");
      } else if (assignedFilter !== "all" && assignedFilter !== "me") {
        // Specific member ID
        params.set("assignedTo", assignedFilter);
      }

      params.set("sort", "new");
      params.set("showHidden", "true");
      params.set("classification", classificationTab);

      const res = await fetch(`/api/issues?${params.toString()}`);
      const data = await res.json();

      if (data.success) {
        setIssues(data.data.issues);
      }
    } catch (error) {
      console.error("Failed to fetch issues:", error);
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, reviewedFilter, datePreset, customDateFrom, customDateTo, classificationTab, assignedFilter, myMemberId]);

  useEffect(() => {
    setLoading(true);
    fetchIssues();
  }, [fetchIssues]);
  useFeedbackAgentRefresh("issues", fetchIssues);

  const handleStatusChange = async (issueId: string, newStatus: IssueStatus) => {
    setActionLoading(issueId);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if ((await res.json()).success) {
        fetchIssues();
      }
    } catch (error) {
      console.error("Failed to update status:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleReviewed = async (issueId: string, currentlyReviewed: boolean) => {
    // Optimistic update
    setIssues((prev) =>
      prev.map((i) => (i.id === issueId ? { ...i, isReviewed: !currentlyReviewed } : i))
    );
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isReviewed: !currentlyReviewed }),
      });
      if (!(await res.json()).success) {
        fetchIssues(); // Revert on failure
      }
    } catch {
      fetchIssues(); // Revert on failure
    }
  };

  const handleToggleHidden = async (issueId: string, currentlyHidden: boolean) => {
    setActionLoading(issueId);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isHidden: !currentlyHidden }),
      });
      if ((await res.json()).success) {
        fetchIssues();
      }
    } catch (error) {
      console.error("Failed to toggle hidden:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const handleToggleLocked = async (issueId: string, currentlyLocked: boolean) => {
    setActionLoading(issueId);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isLocked: !currentlyLocked }),
      });
      if ((await res.json()).success) {
        fetchIssues();
      }
    } catch (error) {
      console.error("Failed to toggle locked:", error);
    } finally {
      setActionLoading(null);
    }
  };

  const filteredIssues = issues.filter((issue) =>
    issue.title.toLowerCase().includes(search.toLowerCase())
  );

  const hasActiveFilters = reviewedFilter !== "all" || datePreset !== "all" || assignedFilter !== "all";

  const handleAssignIssue = async (issueId: string, memberId: string | null) => {
    setActionLoading(issueId);
    try {
      const res = await fetch(`/api/admin/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToMemberId: memberId }),
      });
      if ((await res.json()).success) {
        fetchIssues();
      }
    } catch (error) {
      console.error("Failed to assign issue:", error);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/admin">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Issue Triage</h1>
            <p className="text-muted-foreground">
              Manage and triage all feedback from users.
            </p>
          </div>
        </div>
        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as ViewMode)}>
          <TabsList>
            <TabsTrigger value="table" className="gap-2">
              <TableIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Table</span>
            </TabsTrigger>
            <TabsTrigger value="kanban" className="gap-2">
              <LayoutGrid className="h-4 w-4" />
              <span className="hidden sm:inline">Kanban</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Classification Toggle */}
      <Tabs value={classificationTab} onValueChange={(v) => setClassificationTab(v as ClassificationTab)}>
        <TabsList>
          <TabsTrigger value="public_ticket" className="gap-2">
            <Globe className="h-4 w-4" />
            Public Tickets
          </TabsTrigger>
          <TabsTrigger value="helpdesk_ticket" className="gap-2">
            <Headphones className="h-4 w-4" />
            Helpdesk Tickets
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Filters - only shown in table view */}
      {viewMode === "table" && (
        <Card>
          <CardContent className="pt-4">
            <div className="flex flex-wrap gap-3">
              {/* Search */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search issues..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-10"
                />
              </div>

              {/* Type */}
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                  <SelectItem value="bug">Bug</SelectItem>
                  <SelectItem value="feature">Feature</SelectItem>
                </SelectContent>
              </Select>

              {/* Status */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="investigating">Investigating</SelectItem>
                  <SelectItem value="planned">Planned</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="shipped">Shipped</SelectItem>
                  <SelectItem value="wont_fix">Won&apos;t Fix</SelectItem>
                </SelectContent>
              </Select>

              {/* Reviewed */}
              <Select value={reviewedFilter} onValueChange={(v) => setReviewedFilter(v as ReviewedFilter)}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Reviewed" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Tickets</SelectItem>
                  <SelectItem value="unreviewed">
                    <div className="flex items-center gap-2">
                      <Circle className="h-3 w-3 text-orange-500" />
                      Unreviewed
                    </div>
                  </SelectItem>
                  <SelectItem value="reviewed">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3 w-3 text-green-500" />
                      Reviewed
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Date Presets */}
              <Select value={datePreset} onValueChange={(v) => {
                setDatePreset(v as DatePreset);
                if (v !== "custom") {
                  setCustomDateFrom(undefined);
                  setCustomDateTo(undefined);
                }
              }}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Date range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="7days">Last 7 Days</SelectItem>
                  <SelectItem value="30days">Last 30 Days</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>

              {/* Assigned To */}
              <Select value={assignedFilter} onValueChange={setAssignedFilter}>
                <SelectTrigger className="w-[170px]">
                  <span className="flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5" />
                    <SelectValue placeholder="Assigned To" />
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Assignments</SelectItem>
                  {myMemberId && <SelectItem value="me">Assigned to Me</SelectItem>}
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {activeMembers
                    .filter((m) => m.id !== myMemberId)
                    .map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>

              {/* Custom date picker (only when "custom" is selected) */}
              {datePreset === "custom" && (
                <div className="flex items-center gap-2">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-9 gap-2 text-xs">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {customDateFrom ? format(customDateFrom, "MMM d") : "From"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={customDateFrom}
                        onSelect={setCustomDateFrom}
                      />
                    </PopoverContent>
                  </Popover>
                  <span className="text-xs text-muted-foreground">to</span>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" size="sm" className="h-9 gap-2 text-xs">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {customDateTo ? format(customDateTo, "MMM d") : "To"}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={customDateTo}
                        onSelect={setCustomDateTo}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              )}

              {/* Clear filters */}
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 gap-1 text-xs text-muted-foreground"
                  onClick={() => {
                    setReviewedFilter("all");
                    setDatePreset("all");
                    setAssignedFilter("all");
                    setCustomDateFrom(undefined);
                    setCustomDateTo(undefined);
                  }}
                >
                  <X className="h-3 w-3" />
                  Clear
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table View */}
      {viewMode === "table" && (
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 space-y-4">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                No issues found matching your filters.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10 text-center"></TableHead>
                    <TableHead className="w-[45%]">Issue</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assigned</TableHead>
                    <TableHead className="text-center">Votes</TableHead>
                    <TableHead className="text-center">Comments</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredIssues.map((issue) => {
                    const type = typeConfig[issue.type];
                    const status = statusConfig[issue.status];
                    const TypeIcon = type?.icon || Bug;

                    return (
                      <TableRow
                        key={issue.id}
                        className={cn(issue.isHidden && "opacity-50")}
                      >
                        {/* Reviewed checkmark */}
                        <TableCell className="text-center px-2">
                          <button
                            onClick={() => handleToggleReviewed(issue.id, issue.isReviewed)}
                            className="inline-flex items-center justify-center rounded-md p-1 transition-colors hover:bg-muted"
                            title={issue.isReviewed ? "Mark as unreviewed" : "Mark as reviewed"}
                          >
                            {issue.isReviewed ? (
                              <CheckCircle2 className="h-5 w-5 text-green-500" />
                            ) : (
                              <Circle className="h-5 w-5 text-muted-foreground/40 hover:text-green-400" />
                            )}
                          </button>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-start gap-3">
                            <TypeIcon className={cn("h-4 w-4 mt-1 shrink-0", type?.color)} />
                            <div className="min-w-0">
                              <Link
                                href={`/issues/${issue.id}`}
                                className="font-medium hover:underline line-clamp-1"
                              >
                                {issue.title}
                              </Link>
                              <div className="flex items-center gap-2 mt-1">
                                <Badge variant="outline" className="text-xs">
                                  {issue.app.displayName}
                                </Badge>
                                {issue.isHidden && (
                                  <Badge variant="secondary" className="text-xs">
                                    Hidden
                                  </Badge>
                                )}
                                {issue.isLocked && (
                                  <Badge variant="secondary" className="text-xs">
                                    Locked
                                  </Badge>
                                )}

                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={issue.status}
                            onValueChange={(v) => handleStatusChange(issue.id, v as IssueStatus)}
                            disabled={actionLoading === issue.id}
                          >
                            <SelectTrigger className="h-8 w-[140px]">
                              <SelectValue>
                                <div className="flex items-center gap-2">
                                  <div className={cn("h-2 w-2 rounded-full", status?.color)} />
                                  <span className="text-xs">{status?.label}</span>
                                </div>
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(statusConfig).map(([value, config]) => (
                                <SelectItem key={value} value={value}>
                                  <div className="flex items-center gap-2">
                                    <div className={cn("h-2 w-2 rounded-full", config.color)} />
                                    {config.label}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={issue.assignedTo?.id || "unassigned"}
                            onValueChange={(v) => handleAssignIssue(issue.id, v === "unassigned" ? null : v)}
                            disabled={actionLoading === issue.id}
                          >
                            <SelectTrigger className="h-8 w-[120px]">
                              <SelectValue>
                                <span className="text-xs">
                                  {issue.assignedTo?.name || "Unassigned"}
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
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-1 text-muted-foreground">
                            <ChevronUp className="h-4 w-4" />
                            <span>{issue._count.votes}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-center gap-1 text-muted-foreground">
                            <MessageSquare className="h-4 w-4" />
                            <span>{issue._count.comments}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDistanceToNow(new Date(issue.createdAt), { addSuffix: true })}
                        </TableCell>
                        <TableCell className="text-right">
                          {actionLoading === issue.id ? (
                            <Loader2 className="h-4 w-4 animate-spin ml-auto" />
                          ) : (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem asChild>
                                  <Link href={`/issues/${issue.id}`}>
                                    <Eye className="mr-2 h-4 w-4" />
                                    View Details
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleToggleReviewed(issue.id, issue.isReviewed)}
                                >
                                  {issue.isReviewed ? (
                                    <>
                                      <Circle className="mr-2 h-4 w-4" />
                                      Mark Unreviewed
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="mr-2 h-4 w-4 text-green-500" />
                                      Mark Reviewed
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleToggleHidden(issue.id, issue.isHidden)}
                                >
                                  {issue.isHidden ? (
                                    <>
                                      <Eye className="mr-2 h-4 w-4" />
                                      Unhide
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="mr-2 h-4 w-4" />
                                      Hide
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => handleToggleLocked(issue.id, issue.isLocked)}
                                >
                                  {issue.isLocked ? (
                                    <>
                                      <Unlock className="mr-2 h-4 w-4" />
                                      Unlock Comments
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="mr-2 h-4 w-4" />
                                      Lock Comments
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />

                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Kanban View - full width, breaks out of container constraints */}
      {viewMode === "kanban" && (
        <div className="relative w-screen left-[calc(-50vw+50%)] px-4 sm:px-6 lg:px-8">
          <KanbanBoard
            issuesByStatus={kanbanState.issuesByStatus}
            hasMoreByStatus={kanbanState.hasMoreByStatus}
            loadingByStatus={kanbanState.loadingByStatus}
            onStatusChange={kanbanState.handleStatusChange}
            onLoadMore={kanbanState.loadMore}
          />
        </div>
      )}
    </div>
  );
}
