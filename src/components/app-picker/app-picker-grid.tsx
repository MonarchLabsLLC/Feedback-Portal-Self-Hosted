"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Search, Check, X, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_ICON_MAP, APP_COLOR_MAP, GENERAL_CATEGORY_SLUGS } from "./app-icons";

interface App {
  id: string;
  slug: string;
  displayName: string;
}

interface AppPickerGridProps {
  apps: App[];
  selectedAppId?: string;
  onSelect: (appId: string) => void;
  onClose?: () => void;
  showAllOption?: boolean;
}

const DEFAULT_COLORS: [string, string, string] = [
  "bg-gray-100 dark:bg-gray-900/40",
  "text-gray-600 dark:text-gray-400",
  "group-hover:bg-gray-200 dark:group-hover:bg-gray-900/60",
];

export function AppPickerGrid({
  apps,
  selectedAppId,
  onSelect,
  onClose,
  showAllOption = false,
}: AppPickerGridProps) {
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => searchRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  const { productApps, generalApps } = useMemo(() => {
    const products: App[] = [];
    const general: App[] = [];
    for (const app of apps) {
      if (GENERAL_CATEGORY_SLUGS.has(app.slug)) {
        general.push(app);
      } else {
        products.push(app);
      }
    }
    return { productApps: products, generalApps: general };
  }, [apps]);

  const filteredProducts = useMemo(() => {
    if (!search) return productApps;
    const q = search.toLowerCase();
    return productApps.filter((a) => a.displayName.toLowerCase().includes(q));
  }, [productApps, search]);

  const filteredGeneral = useMemo(() => {
    if (!search) return generalApps;
    const q = search.toLowerCase();
    return generalApps.filter((a) => a.displayName.toLowerCase().includes(q));
  }, [generalApps, search]);

  const handleSelect = (appId: string) => {
    onSelect(appId);
    onClose?.();
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-8 py-5">
        <div>
          <h2 className="text-2xl font-bold">Choose an App</h2>
          <p className="text-base text-muted-foreground">
            Select which product this is about
          </p>
        </div>
        <button
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="h-6 w-6" />
        </button>
      </div>

      {/* Search */}
      <div className="border-b px-8 py-4">
        <div className="relative max-w-xl">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={searchRef}
            type="text"
            placeholder="Search apps..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border bg-muted/50 py-3 pl-12 pr-10 text-base outline-none placeholder:text-muted-foreground focus:bg-background focus:ring-2 focus:ring-ring"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-4 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        {/* "All Apps" option for filters */}
        {showAllOption && !search && (
          <div className="mb-6">
            <button
              onClick={() => handleSelect("all")}
              className={cn(
                "flex w-full items-center gap-4 rounded-2xl border-2 px-5 py-4 text-base font-semibold transition-all",
                selectedAppId === "all" || !selectedAppId
                  ? "border-primary bg-primary/5 text-primary shadow-sm"
                  : "border-border/50 hover:border-border hover:bg-accent"
              )}
            >
              <div
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-xl",
                  selectedAppId === "all" || !selectedAppId
                    ? "bg-primary text-primary-foreground"
                    : "bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400"
                )}
              >
                <Layers className="h-6 w-6" />
              </div>
              All Apps
              {(selectedAppId === "all" || !selectedAppId) && (
                <Check className="ml-auto h-6 w-6" />
              )}
            </button>
          </div>
        )}

        {/* Apps grid */}
        {filteredProducts.length > 0 && (
          <div className="mb-8">
            <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              Apps
            </p>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
              {filteredProducts.map((app) => {
                const Icon = APP_ICON_MAP[app.slug] || Layers;
                const [bg, fg, hoverBg] = APP_COLOR_MAP[app.slug] || DEFAULT_COLORS;
                const isSelected = selectedAppId === app.id;
                return (
                  <button
                    key={app.id}
                    onClick={() => handleSelect(app.id)}
                    className={cn(
                      "group relative flex flex-col items-center gap-3 rounded-2xl border-2 p-5 text-center transition-all duration-200",
                      "hover:shadow-lg hover:-translate-y-1 active:translate-y-0 active:shadow-md",
                      isSelected
                        ? "border-primary bg-primary/5 shadow-md ring-2 ring-primary/20"
                        : "border-transparent bg-card hover:border-border hover:bg-accent/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-16 w-16 items-center justify-center rounded-2xl transition-all duration-200",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-lg"
                          : cn(bg, fg, hoverBg)
                      )}
                    >
                      <Icon className="h-8 w-8" />
                    </div>
                    <span
                      className={cn(
                        "line-clamp-2 text-sm font-semibold leading-snug",
                        isSelected
                          ? "text-primary"
                          : "text-foreground/80 group-hover:text-foreground"
                      )}
                    >
                      {app.displayName}
                    </span>
                    {isSelected && (
                      <div className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary shadow-lg ring-2 ring-background">
                        <Check className="h-4 w-4 text-primary-foreground" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* General categories */}
        {filteredGeneral.length > 0 && (
          <div>
            <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              General
            </p>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
              {filteredGeneral.map((app) => {
                const Icon = APP_ICON_MAP[app.slug] || Layers;
                const [bg, fg, hoverBg] = APP_COLOR_MAP[app.slug] || DEFAULT_COLORS;
                const isSelected = selectedAppId === app.id;
                return (
                  <button
                    key={app.id}
                    onClick={() => handleSelect(app.id)}
                    className={cn(
                      "group relative flex flex-col items-center gap-3 rounded-2xl border-2 p-5 text-center transition-all duration-200",
                      "hover:shadow-lg hover:-translate-y-1 active:translate-y-0 active:shadow-md",
                      isSelected
                        ? "border-primary bg-primary/5 shadow-md ring-2 ring-primary/20"
                        : "border-transparent bg-card hover:border-border hover:bg-accent/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-16 w-16 items-center justify-center rounded-2xl transition-all duration-200",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-lg"
                          : cn(bg, fg, hoverBg)
                      )}
                    >
                      <Icon className="h-8 w-8" />
                    </div>
                    <span
                      className={cn(
                        "line-clamp-2 text-sm font-semibold leading-snug",
                        isSelected ? "text-primary" : "text-foreground/80 group-hover:text-foreground"
                      )}
                    >
                      {app.displayName}
                    </span>
                    {isSelected && (
                      <div className="absolute -top-2 -right-2 flex h-7 w-7 items-center justify-center rounded-full bg-primary shadow-lg ring-2 ring-background">
                        <Check className="h-4 w-4 text-primary-foreground" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* No results */}
        {filteredProducts.length === 0 && filteredGeneral.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20">
            <Search className="mb-4 h-14 w-14 text-muted-foreground/40" />
            <p className="text-lg font-medium text-muted-foreground">
              No apps found matching &ldquo;{search}&rdquo;
            </p>
            <button
              onClick={() => setSearch("")}
              className="mt-3 text-base text-primary hover:underline"
            >
              Clear search
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
