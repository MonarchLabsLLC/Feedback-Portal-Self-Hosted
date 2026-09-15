"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  ArrowDownAZ,
  ArrowUpZA,
  CheckCircle2,
  ChevronDown,
  Circle,
  Columns3,
  Layers,
  LayoutGrid,
  List,
  Package,
  Search,
  UserPlus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AppPickerGrid } from "@/components/app-picker";
import { APP_ICON_MAP } from "@/components/app-picker";
import { DateFilterPopover } from "@/components/issues/date-filter-popover";
import { useViewMode } from "@/components/providers/view-mode-provider";
import { useAuth } from "@/hooks/useAuth";
import { useTeamMembers, useMyTeamIdentity } from "@/hooks/use-team-members";

interface App {
  id: string;
  slug: string;
  displayName: string;
}

interface IssueFiltersProps {
  apps: App[];
}

function getDatePresetRange(preset: string): { from?: string; to?: string } {
  const now = new Date();
  const today = now.toISOString().split("T")[0];

  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "3d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 3);
      return { from: d.toISOString().split("T")[0], to: today };
    }
    case "7d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      return { from: d.toISOString().split("T")[0], to: today };
    }
    case "30d": {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      return { from: d.toISOString().split("T")[0], to: today };
    }
    default:
      return {};
  }
}

export function IssueFilters({ apps }: IssueFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pickerOpen, setPickerOpen] = useState(false);
  const { isAdminView } = useViewMode();
  const { user } = useAuth();

  const hasAdminRole =
    user?.role === "admin" ||
    user?.role === "superadmin" ||
    user?.role === "support";
  const showAdminFilters = hasAdminRole && isAdminView;

  // Team members for assignment filter (admin only)
  const { activeMembers } = useTeamMembers();
  const { myMemberId } = useMyTeamIdentity();

  // Lifecycle defaults differ by role
  const defaultLifecycle = showAdminFilters ? "triage" : "active";

  const currentSearch = searchParams.get("search") || "";
  const currentApp = searchParams.get("appId") || "all";
  const currentType = searchParams.get("type") || "all";
  const currentSort = searchParams.get("sort") || "upvotes";
  const currentView = searchParams.get("view") || "list";
  const currentReviewed = searchParams.get("reviewed") || "all";
  const currentDatePreset = searchParams.get("datePreset") || null;
  const currentDateFrom = searchParams.get("dateFrom") || null;
  const currentDateTo = searchParams.get("dateTo") || null;
  const currentDateField = (searchParams.get("dateField") || "created") as "created" | "modified";
  const currentLifecycle = searchParams.get("lifecycle") || defaultLifecycle;
  const currentShowShipped = searchParams.get("showShipped") === "true";
  const currentMyTickets = searchParams.get("myTickets") === "true";
  const currentAssignedTo = searchParams.get("assignedTo") || "all";

  const [searchValue, setSearchValue] = useState(currentSearch);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const restoredRef = useRef(false);

  // Restore saved view preferences on initial load (when URL has no explicit view params)
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;

    // Only restore if the URL has NO filter/view params at all (bare /issues)
    const hasExplicitParams = searchParams.has("view") || searchParams.has("sort") ||
      searchParams.has("lifecycle") || searchParams.has("showShipped") ||
      searchParams.has("search") || searchParams.has("appId") ||
      searchParams.has("type") || searchParams.has("assignedTo");
    if (hasExplicitParams) return;

    try {
      const saved = localStorage.getItem("issues-view-prefs");
      if (!saved) return;
      const prefs = JSON.parse(saved);
      const params = new URLSearchParams();
      if (prefs.view && prefs.view !== "list") params.set("view", prefs.view);
      if (prefs.sort && prefs.sort !== "upvotes") params.set("sort", prefs.sort);
      if (prefs.lifecycle && prefs.lifecycle !== defaultLifecycle) params.set("lifecycle", prefs.lifecycle);
      if (prefs.showShipped) params.set("showShipped", "true");
      if (params.toString()) {
        router.replace(`/issues?${params.toString()}`);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Save view preferences to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem("issues-view-prefs", JSON.stringify({
        view: currentView,
        sort: currentSort,
        lifecycle: currentLifecycle,
        showShipped: currentShowShipped,
      }));
    } catch {
      // Ignore localStorage errors
    }
  }, [currentView, currentSort, currentLifecycle, currentShowShipped]);

  // Sync local state when URL param changes externally
  useEffect(() => {
    setSearchValue(currentSearch);
  }, [currentSearch]);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      if (value.trim()) {
        params.set("search", value.trim());
      } else {
        params.delete("search");
      }
      params.delete("page");
      router.push(`/issues?${params.toString()}`);
    }, 300);
  };

  const clearSearch = () => {
    setSearchValue("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("search");
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const selectedApp = apps.find((a) => a.id === currentApp);
  const SelectedIcon = selectedApp
    ? APP_ICON_MAP[selectedApp.slug] || Layers
    : null;

  const updateFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "all" || (key === "view" && value === "list")) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const updateLifecycle = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    // Clean URL: omit param when it matches default
    if (value === defaultLifecycle) {
      params.delete("lifecycle");
    } else {
      params.set("lifecycle", value);
    }
    // Reset showShipped when switching tabs (user can re-enable)
    params.delete("showShipped");
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const toggleShowShipped = (checked: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (checked) {
      params.set("showShipped", "true");
    } else {
      params.delete("showShipped");
    }
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const updateDatePreset = (preset: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!preset) {
      params.delete("datePreset");
      params.delete("dateFrom");
      params.delete("dateTo");
    } else {
      const range = getDatePresetRange(preset);
      params.set("datePreset", preset);
      if (range.from) params.set("dateFrom", range.from);
      else params.delete("dateFrom");
      if (range.to) params.set("dateTo", range.to);
      else params.delete("dateTo");
    }
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const updateDateField = (field: "created" | "modified") => {
    const params = new URLSearchParams(searchParams.toString());
    if (field === "created") {
      params.delete("dateField");
    } else {
      params.set("dateField", field);
    }
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const updateCustomDateRange = (from: string | null, to: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    // Clear preset when using custom range
    params.delete("datePreset");
    if (from) params.set("dateFrom", from);
    else params.delete("dateFrom");
    if (to) params.set("dateTo", to);
    else params.delete("dateTo");
    params.delete("page");
    router.push(`/issues?${params.toString()}`);
  };

  const hasActiveFilters =
    currentApp !== "all" ||
    currentType !== "all" ||
    currentReviewed !== "all" ||
    !!currentDatePreset ||
    !!currentDateFrom ||
    !!currentDateTo ||
    currentAssignedTo !== "all" ||
    currentMyTickets ||
    currentSearch !== "" ||
    currentLifecycle !== defaultLifecycle ||
    currentShowShipped;

  const clearAllFilters = () => {
    setSearchValue("");
    const params = new URLSearchParams();
    if (currentSort !== "upvotes") params.set("sort", currentSort);
    if (currentView !== "list") params.set("view", currentView);
    router.push(`/issues?${params.toString()}`);
  };

  // Determine if "Include Shipped" toggle should be visible
  // Hidden on user "Completed" tab (shipped is the whole point)
  const hideShippedToggle = !showAdminFilters && currentLifecycle === "completed";

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
        <Input
          value={searchValue}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search issues..."
          className="pl-9 pr-9 border-primary/30 focus-visible:border-primary"
        />
        {searchValue && (
          <button
            onClick={clearSearch}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Lifecycle tabs + Assigned To + Include Shipped toggle */}
      <TooltipProvider delayDuration={500}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {showAdminFilters ? (
            <Tabs value={currentLifecycle} onValueChange={updateLifecycle}>
              <TabsList>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">
                      <TabsTrigger value="triage" className="data-[state=active]:text-primary">
                        Triage
                      </TabsTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px]">
                    New, unprocessed tickets that need review. Only shows issues with &ldquo;Open&rdquo; status.
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">
                      <TabsTrigger value="pipeline" className="data-[state=active]:text-primary">
                        Pipeline
                      </TabsTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px]">
                    Tickets actively being worked on. Shows Investigating, Planned, and In Progress statuses.
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">
                      <TabsTrigger value="all" className="data-[state=active]:text-primary">
                        All
                      </TabsTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px]">
                    Every ticket across all statuses. Use &ldquo;Include Shipped&rdquo; to also see completed and won&apos;t-fix tickets.
                  </TooltipContent>
                </Tooltip>
              </TabsList>
            </Tabs>
          ) : (
            <Tabs value={currentLifecycle} onValueChange={updateLifecycle}>
              <TabsList>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">
                      <TabsTrigger value="active" className="data-[state=active]:text-primary">
                        Active
                      </TabsTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px]">
                    Tickets that are open or being worked on. Excludes shipped and closed tickets.
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex">
                      <TabsTrigger value="completed" className="data-[state=active]:text-primary">
                        <Package className="mr-1.5 h-3.5 w-3.5" />
                        Completed
                      </TabsTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="max-w-[220px]">
                    Tickets that have been shipped or marked as won&apos;t fix.
                  </TooltipContent>
                </Tooltip>
              </TabsList>
            </Tabs>
          )}

          {/* Assigned To filter (admin only, inline with tabs) */}
          {showAdminFilters && (
            <Select value={currentAssignedTo} onValueChange={(v) => updateFilter("assignedTo", v)}>
              <SelectTrigger className="w-[160px] h-8 text-xs">
                <span className="flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  <SelectValue placeholder="All Assignments" />
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Assignments</SelectItem>
                {myMemberId && (
                  <SelectItem value={`me:${myMemberId}`}>Assigned to Me</SelectItem>
                )}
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
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* App Sort toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => {
                  if (currentSort === "app-asc") {
                    updateFilter("sort", "app-desc");
                  } else if (currentSort === "app-desc") {
                    updateFilter("sort", "upvotes");
                  } else {
                    updateFilter("sort", "app-asc");
                  }
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                  "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
                  currentSort === "app-asc" || currentSort === "app-desc"
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground"
                )}
              >
                {currentSort === "app-desc" ? (
                  <ArrowUpZA className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDownAZ className="h-3.5 w-3.5" />
                )}
                {currentSort === "app-asc"
                  ? "App A→Z"
                  : currentSort === "app-desc"
                    ? "App Z→A"
                    : "App Sort"}
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[220px]">
              {currentSort === "app-asc"
                ? "Sorting by app name A→Z. Click to reverse."
                : currentSort === "app-desc"
                  ? "Sorting by app name Z→A. Click to turn off."
                  : "Sort all tickets by app name alphabetically."}
            </TooltipContent>
          </Tooltip>

          {/* Include Shipped toggle */}
          {!hideShippedToggle && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="flex items-center gap-2">
                  <Switch
                    id="show-shipped"
                    checked={currentShowShipped}
                    onCheckedChange={toggleShowShipped}
                    className="scale-90"
                  />
                  <Label htmlFor="show-shipped" className="text-xs text-muted-foreground cursor-pointer whitespace-nowrap">
                    Include Shipped
                  </Label>
                </div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[220px]">
                When enabled, shipped and won&apos;t-fix tickets are included in the current view.
              </TooltipContent>
            </Tooltip>
          )}

          {/* My Tickets toggle */}
          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center gap-2">
                <Switch
                  id="my-tickets"
                  checked={currentMyTickets}
                  onCheckedChange={(checked) => {
                    const params = new URLSearchParams(searchParams.toString());
                    if (checked) {
                      params.set("myTickets", "true");
                    } else {
                      params.delete("myTickets");
                    }
                    params.delete("page");
                    router.push(`/issues?${params.toString()}`);
                  }}
                  className="scale-90"
                />
                <Label htmlFor="my-tickets" className="text-xs text-muted-foreground cursor-pointer whitespace-nowrap">
                  My Tickets
                </Label>
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[220px]">
              Show only tickets you created.
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
      </TooltipProvider>

      <TooltipProvider delayDuration={500}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      {/* Sort tabs */}
      <Tabs value={currentSort} onValueChange={(v) => updateFilter("sort", v)}>
        <TabsList className="w-full sm:w-auto">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex flex-1 sm:flex-initial">
                <TabsTrigger value="upvotes" className="flex-1 data-[state=active]:text-primary">Up Votes</TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[200px]">
              Sort by most upvoted tickets first.
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex flex-1 sm:flex-initial">
                <TabsTrigger value="hot" className="flex-1 data-[state=active]:text-primary">Hot</TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[200px]">
              Recent tickets with the most activity and engagement.
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex flex-1 sm:flex-initial">
                <TabsTrigger value="new" className="flex-1 data-[state=active]:text-primary">New</TabsTrigger>
              </span>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[200px]">
              Sort by newest tickets first.
            </TooltipContent>
          </Tooltip>
        </TabsList>
      </Tabs>

      {/* Filters + View Toggle */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {/* App filter - modal picker */}
        <button
          onClick={() => setPickerOpen(true)}
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm transition-colors",
            "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
            "w-full sm:w-[160px] lg:w-[200px]",
            currentApp !== "all"
              ? "border-primary/50 text-foreground font-medium"
              : "border-primary/30 text-foreground"
          )}
        >
          {SelectedIcon ? (
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
              <SelectedIcon className="h-3 w-3" />
            </div>
          ) : (
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
              <Layers className="h-3 w-3" />
            </div>
          )}
          <span className="flex-1 truncate text-left">
            {selectedApp?.displayName || "All Apps"}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </button>

        <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
          <DialogContent
            showCloseButton={false}
            className="w-[80vw] max-w-6xl sm:max-w-6xl h-[85vh] p-0 gap-0 overflow-hidden flex flex-col"
          >
            <DialogTitle className="sr-only">Choose an App</DialogTitle>
            <AppPickerGrid
              apps={apps}
              selectedAppId={currentApp}
              onSelect={(id) => updateFilter("appId", id)}
              onClose={() => setPickerOpen(false)}
              showAllOption
            />
          </DialogContent>
        </Dialog>

        {/* Type filter */}
        <Select value={currentType} onValueChange={(v) => updateFilter("type", v)}>
          <SelectTrigger className="w-full sm:w-[120px] lg:w-[140px]">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="critical">Critical</SelectItem>
            <SelectItem value="bug">Bug</SelectItem>
            <SelectItem value="feature">Feature</SelectItem>
          </SelectContent>
        </Select>

        {/* Reviewed filter (admin only) */}
        {showAdminFilters && (
          <Select value={currentReviewed} onValueChange={(v) => updateFilter("reviewed", v)}>
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue placeholder="All Reviews" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                <span className="flex items-center gap-1.5">All Reviews</span>
              </SelectItem>
              <SelectItem value="false">
                <span className="flex items-center gap-1.5">
                  <Circle className="h-3 w-3 text-muted-foreground" />
                  Unreviewed
                </span>
              </SelectItem>
              <SelectItem value="true">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3 w-3 text-green-500" />
                  Reviewed
                </span>
              </SelectItem>
            </SelectContent>
          </Select>
        )}

        {/* Date filter (all users) */}
        <DateFilterPopover
          dateField={currentDateField}
          activePreset={currentDatePreset}
          dateFrom={currentDateFrom}
          dateTo={currentDateTo}
          onDateFieldChange={updateDateField}
          onPresetChange={updateDatePreset}
          onCustomRangeChange={updateCustomDateRange}
        />

        {/* View toggle */}
        <div className="flex items-center rounded-md border border-border">
          <button
            onClick={() => updateFilter("view", "list")}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-l-md transition-colors",
              currentView === "list"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
            title="List view"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => updateFilter("view", "grid")}
            className={cn(
              "flex h-9 w-9 items-center justify-center border-l transition-colors",
              currentView === "grid"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
            title="Grid view"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => updateFilter("view", "kanban")}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-r-md border-l transition-colors",
              currentView === "kanban"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
            title="Kanban view"
          >
            <Columns3 className="h-4 w-4" />
          </button>
        </div>
      </div>
      </div>
      </TooltipProvider>

      {/* Clear filters */}
      {hasActiveFilters && (
        <div className="flex justify-end">
          <button
            onClick={clearAllFilters}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="h-3 w-3" />
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
