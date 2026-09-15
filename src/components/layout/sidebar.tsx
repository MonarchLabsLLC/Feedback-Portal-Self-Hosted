"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  MessageSquarePlus,
  Settings,
  Shield,
  Bug,
  Lightbulb,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

const mainNavItems = [
  {
    title: "All Issues",
    href: "/issues",
    icon: LayoutDashboard,
  },
  {
    title: "Submit Feedback",
    href: "/issues/new",
    icon: MessageSquarePlus,
  },
];

const filterNavItems = [
  {
    title: "Critical",
    href: "/issues?type=critical",
    icon: AlertTriangle,
    color: "text-red-500",
  },
  {
    title: "Bugs",
    href: "/issues?type=bug",
    icon: Bug,
    color: "text-orange-500",
  },
  {
    title: "Features",
    href: "/issues?type=feature",
    icon: Lightbulb,
    color: "text-blue-500",
  },
];

const adminNavItems = [
  {
    title: "Admin Console",
    href: "/admin",
    icon: Shield,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

function SidebarContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  return (
    <div className="flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground">
      {/* Logo */}
      <div className="flex h-16 items-center border-b border-sidebar-border px-6">
        <Link href="/issues" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sidebar-primary">
            <MessageSquarePlus className="h-5 w-5 text-sidebar-primary-foreground" />
          </div>
          <span className="text-lg font-semibold">Feedback</span>
        </Link>
      </div>

      <ScrollArea className="flex-1 px-3 py-4">
        {/* Main Navigation */}
        <div className="space-y-1">
          {mainNavItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Button
                key={item.href}
                variant={isActive ? "secondary" : "ghost"}
                className={cn(
                  "w-full justify-start gap-3",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
                asChild
              >
                <Link href={item.href}>
                  <item.icon className="h-4 w-4" />
                  {item.title}
                </Link>
              </Button>
            );
          })}
        </div>

        <Separator className="my-4 bg-sidebar-border" />

        {/* Filter by Type */}
        <div className="space-y-1">
          <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/60">
            Filter by Type
          </p>
          {filterNavItems.map((item) => {
            const currentPath = search ? `${pathname}?${search}` : pathname;
            const isActive = currentPath === item.href;
            return (
              <Button
                key={item.href}
                variant="ghost"
                className={cn(
                  "w-full justify-start gap-3",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
                asChild
              >
                <Link href={item.href}>
                  <item.icon className={cn("h-4 w-4", item.color)} />
                  {item.title}
                </Link>
              </Button>
            );
          })}
        </div>

        <Separator className="my-4 bg-sidebar-border" />

        {/* Admin Section */}
        <div className="space-y-1">
          <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-sidebar-foreground/60">
            Admin
          </p>
          {adminNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Button
                key={item.href}
                variant="ghost"
                className={cn(
                  "w-full justify-start gap-3",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )}
                asChild
              >
                <Link href={item.href}>
                  <item.icon className="h-4 w-4" />
                  {item.title}
                </Link>
              </Button>
            );
          })}
        </div>
      </ScrollArea>

      {/* User info footer */}
      <div className="border-t border-sidebar-border p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sidebar-accent text-sm font-medium">
            DA
          </div>
          <div className="flex-1 overflow-hidden">
            <p className="truncate text-sm font-medium">Dev Admin</p>
            <p className="truncate text-xs text-sidebar-foreground/60">
              Configure your own identity provider
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <Suspense fallback={<SidebarSkeleton />}>
      <SidebarContent />
    </Suspense>
  );
}

function SidebarSkeleton() {
  return (
    <div className="flex h-full w-64 flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center border-b border-sidebar-border px-6">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-sidebar-accent animate-pulse" />
          <div className="h-4 w-20 bg-sidebar-accent animate-pulse rounded" />
        </div>
      </div>
      <div className="flex-1 px-3 py-4 space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-9 w-full bg-sidebar-accent animate-pulse rounded" />
        ))}
      </div>
    </div>
  );
}
