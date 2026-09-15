"use client";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, Loader2 } from "lucide-react";
import { NotificationItem } from "./notification-item";
import type { NotificationItem as NotificationItemType } from "@/types";

interface NotificationListProps {
  notifications: NotificationItemType[];
  isLoading: boolean;
  hasMore: boolean;
  onLoadMore?: () => void;
  onMarkAsRead?: (id: string) => void;
  onMarkAllAsRead?: () => void;
  maxHeight?: string;
}

export function NotificationList({
  notifications,
  isLoading,
  hasMore,
  onLoadMore,
  onMarkAsRead,
  onMarkAllAsRead,
  maxHeight = "400px",
}: NotificationListProps) {
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  if (isLoading && notifications.length === 0) {
    return (
      <div className="space-y-2 p-2">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="flex gap-3 p-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
        <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mb-3">
          <Bell className="h-6 w-6 text-muted-foreground" />
        </div>
        <p className="text-sm font-medium">No notifications</p>
        <p className="text-xs text-muted-foreground mt-1">
          You&apos;re all caught up!
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Header with Mark All as Read */}
      {unreadCount > 0 && onMarkAllAsRead && (
        <div className="flex items-center justify-between px-3 py-2 border-b">
          <span className="text-xs text-muted-foreground">
            {unreadCount} unread
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-auto py-1 px-2 text-xs"
            onClick={onMarkAllAsRead}
          >
            Mark all as read
          </Button>
        </div>
      )}

      {/* Notifications List */}
      <ScrollArea style={{ maxHeight }} className="overflow-y-auto">
        <div className="space-y-1 p-2">
          {notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onRead={onMarkAsRead}
            />
          ))}
        </div>

        {/* Load More */}
        {hasMore && (
          <div className="p-2 pt-0">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              onClick={onLoadMore}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-3 w-3 mr-2 animate-spin" />
                  Loading...
                </>
              ) : (
                "Load more"
              )}
            </Button>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
