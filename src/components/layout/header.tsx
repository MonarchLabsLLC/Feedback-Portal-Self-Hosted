"use client";

import { portalBrand, portalHomeUrl } from "@/lib/branding";
import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Shield,
  Settings,
  LogOut,
  Sun,
  Moon,
  User,
  ShieldCheck,
  Home,
  ScrollText,
  BookOpen,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FeedbackPortalIcon } from "@/components/icons/feedback-portal-icon";
import { NotificationBell } from "@/components/notifications";
import { useViewMode } from "@/components/providers/view-mode-provider";
import { FeedbackAgentButton } from "@/components/agent-native/feedback-agent-panel";

export function Header() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { viewMode, setViewMode, isAdminView } = useViewMode();

  const hasAdminRole =
    user?.role === "admin" ||
    user?.role === "superadmin" ||
    user?.role === "support";

  const isAdmin = hasAdminRole && isAdminView;


  const userInitials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user?.email?.slice(0, 2).toUpperCase() || "U";

  const handleLogout = () => {
    window.location.href = "/api/auth/logout";
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:h-16 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link href="/issues" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
            <FeedbackPortalIcon size={20} className="text-primary-foreground" />
          </div>
          <span className="hidden text-lg font-semibold sm:inline">{portalBrand}</span>
        </Link>

        {/* Right side - Notifications & User Menu */}
        <div className="flex items-center gap-2">
          <FeedbackAgentButton />
          {/* Home - back to landing page */}
          <Link
            href="/landing"
            className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
          >
            <Home className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Home</span>
          </Link>

          {/* Changelog */}
          <Link
            href="/changelog"
            className="hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex"
          >
            <ScrollText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Changelog</span>
          </Link>



          {/* Admin view mode toggle */}
          {hasAdminRole && (
            <div className="flex items-center gap-1.5 rounded-full border border-border bg-muted/50 p-0.5">
              <button
                aria-label="User view"
                onClick={() => setViewMode("user")}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all",
                  viewMode === "user"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <User className="h-3 w-3" />
                <span className="hidden sm:inline">User</span>
              </button>
              <button
                aria-label="Admin view"
                onClick={() => setViewMode("admin")}
                className={cn(
                  "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-all",
                  viewMode === "admin"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ShieldCheck className="h-3 w-3" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            </div>
          )}

          <NotificationBell enabled={!!user} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative h-9 w-9 rounded-full">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-primary">
                    {userInitials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end" forceMount>
              {/* User Info */}
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">
                    {user?.name || "User"}
                  </p>
                  <p className="text-xs leading-none text-muted-foreground">
                    {user?.email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              <div className="sm:hidden">
                <DropdownMenuItem asChild><Link href="/landing"><Home className="mr-2 h-4 w-4" />Home</Link></DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/changelog"><ScrollText className="mr-2 h-4 w-4" />Changelog</Link></DropdownMenuItem>

                <DropdownMenuSeparator />
              </div>

              {portalHomeUrl && <DropdownMenuItem asChild><a href={portalHomeUrl} target="_blank" rel="noopener noreferrer">Your platform</a></DropdownMenuItem>}
              {user && ["admin", "superadmin"].includes(user.role) && <DropdownMenuItem asChild><Link href="/admin/ai-settings"><Settings className="mr-2 h-4 w-4" />AI Settings</Link></DropdownMenuItem>}
              {/* Admin Link (conditional) */}
              {isAdmin && (
                <>
                  <DropdownMenuItem asChild>
                    <Link href="/admin" className="cursor-pointer">
                      <Shield className="mr-2 h-4 w-4" />
                      Admin Console
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}

              {/* Settings */}
              <DropdownMenuItem asChild>
                <Link href="/user-guide" className="cursor-pointer"><BookOpen className="mr-2 h-4 w-4" />User Guide</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings" className="cursor-pointer">
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </Link>
              </DropdownMenuItem>

              {/* Theme Toggle */}
              <DropdownMenuItem
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="cursor-pointer"
              >
                {theme === "dark" ? (
                  <Sun className="mr-2 h-4 w-4" />
                ) : (
                  <Moon className="mr-2 h-4 w-4" />
                )}
                {theme === "dark" ? "Light Mode" : "Dark Mode"}
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              {/* Logout */}
              <DropdownMenuItem
                onClick={handleLogout}
                className="cursor-pointer text-destructive focus:text-destructive"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
