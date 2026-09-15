"use client";

import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useNotifications } from "@/hooks/use-notifications";
import { NotificationList } from "./notification-list";
import { cn } from "@/lib/utils";

interface NotificationBellProps {
  className?: string;
  enabled?: boolean;
}

export function NotificationBell({ className, enabled = true }: NotificationBellProps) {
  const {
    notifications,
    unreadCount,
    hasMore,
    isLoading,
    markAsRead,
    markAllAsRead,
    loadMore,
  } = useNotifications({ pollInterval: 30000, enabled });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("relative", className)}
          aria-label={`Notifications ${unreadCount > 0 ? `(${unreadCount} unread)` : ""}`}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-destructive text-destructive-foreground text-[10px] font-medium flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[380px] p-0"
        sideOffset={8}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h4 className="font-semibold text-sm">Notifications</h4>
        </div>
        <NotificationList
          notifications={notifications}
          isLoading={isLoading}
          hasMore={hasMore}
          onLoadMore={loadMore}
          onMarkAsRead={(id) => markAsRead([id])}
          onMarkAllAsRead={markAllAsRead}
          maxHeight="400px"
        />
      </PopoverContent>
    </Popover>
  );
}
