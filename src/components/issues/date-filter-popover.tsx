"use client";

import { useState } from "react";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

type DateField = "created" | "modified";

type DatePreset = "today" | "3d" | "7d" | "30d";

interface DateFilterPopoverProps {
  dateField: DateField;
  activePreset: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  onDateFieldChange: (field: DateField) => void;
  onPresetChange: (preset: DatePreset | null) => void;
  onCustomRangeChange: (from: string | null, to: string | null) => void;
}

const PRESETS: { value: DatePreset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "3d", label: "Last 3 days" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
];

function getPresetLabel(preset: string | null): string | null {
  if (!preset) return null;
  const found = PRESETS.find((p) => p.value === preset);
  return found?.label ?? null;
}

export function DateFilterPopover({
  dateField,
  activePreset,
  dateFrom,
  dateTo,
  onDateFieldChange,
  onPresetChange,
  onCustomRangeChange,
}: DateFilterPopoverProps) {
  const [open, setOpen] = useState(false);

  const hasFilter = activePreset || dateFrom || dateTo;

  // Build display label for the trigger button
  const triggerLabel = (() => {
    if (activePreset) {
      return getPresetLabel(activePreset) ?? "All Time";
    }
    if (dateFrom && dateTo) {
      const from = new Date(dateFrom + "T00:00:00");
      const to = new Date(dateTo + "T00:00:00");
      if (dateFrom === dateTo) {
        return format(from, "MMM d, yyyy");
      }
      return `${format(from, "MMM d")} - ${format(to, "MMM d")}`;
    }
    if (dateFrom) {
      return `From ${format(new Date(dateFrom + "T00:00:00"), "MMM d")}`;
    }
    if (dateTo) {
      return `Until ${format(new Date(dateTo + "T00:00:00"), "MMM d")}`;
    }
    return "All Time";
  })();

  // Convert dateFrom/dateTo strings to DateRange for the calendar
  const selectedRange: DateRange | undefined =
    dateFrom || dateTo
      ? {
          from: dateFrom ? new Date(dateFrom + "T00:00:00") : undefined,
          to: dateTo ? new Date(dateTo + "T00:00:00") : undefined,
        }
      : undefined;

  const handleRangeSelect = (range: DateRange | undefined) => {
    if (!range) {
      onCustomRangeChange(null, null);
      return;
    }
    const from = range.from
      ? range.from.toISOString().split("T")[0]
      : null;
    const to = range.to
      ? range.to.toISOString().split("T")[0]
      : range.from
        ? range.from.toISOString().split("T")[0]
        : null;
    onCustomRangeChange(from, to);
  };

  const handleClear = () => {
    onPresetChange(null);
    onCustomRangeChange(null, null);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm transition-colors",
            "hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none",
            "w-full sm:w-auto",
            hasFilter
              ? "border-primary/50 text-foreground font-medium"
              : "border-primary/30 text-foreground"
          )}
        >
          <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="truncate">{triggerLabel}</span>
          {hasFilter && (
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
              className="ml-0.5 shrink-0 rounded-full p-0.5 hover:bg-muted-foreground/20 transition-colors"
            >
              <X className="h-3 w-3" />
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0" sideOffset={8}>
        <div className="p-3 space-y-3">
          {/* Created / Modified toggle */}
          <div className="flex items-center rounded-lg bg-muted p-1 gap-0.5">
            <button
              onClick={() => onDateFieldChange("created")}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                dateField === "created"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Date Created
            </button>
            <button
              onClick={() => onDateFieldChange("modified")}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                dateField === "modified"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Date Modified
            </button>
          </div>

          {/* Presets */}
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.value}
                onClick={() => {
                  onPresetChange(preset.value);
                  setOpen(false);
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  "border hover:bg-accent",
                  activePreset === preset.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-foreground"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-popover px-2 text-muted-foreground">
                or pick a range
              </span>
            </div>
          </div>
        </div>

        {/* Calendar */}
        <div className="p-3 pt-0">
          <Calendar
            mode="range"
            selected={selectedRange}
            onSelect={handleRangeSelect}
            numberOfMonths={1}
            disabled={{ after: new Date() }}
            defaultMonth={
              dateFrom ? new Date(dateFrom + "T00:00:00") : new Date()
            }
          />
        </div>

        {/* Footer */}
        {hasFilter && (
          <div className="border-t px-3 py-2 flex justify-between items-center">
            <span className="text-xs text-muted-foreground">
              {dateField === "created" ? "Created" : "Modified"}
              {activePreset
                ? `: ${getPresetLabel(activePreset)}`
                : dateFrom && dateTo
                  ? `: ${format(new Date(dateFrom + "T00:00:00"), "MMM d")} - ${format(new Date(dateTo + "T00:00:00"), "MMM d, yyyy")}`
                  : ""}
            </span>
            <button
              onClick={handleClear}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Clear
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
