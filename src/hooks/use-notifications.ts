"use client";

import { useState, useEffect, useCallback } from "react";
import { useFeedbackAgentRefresh } from "@/hooks/use-feedback-agent-refresh";
import type { NotificationItem, NotificationsListData } from "@/types";

interface UseNotificationsOptions {
  pollInterval?: number; // in milliseconds, default 30000 (30 seconds)
  enabled?: boolean;
}

interface UseNotificationsReturn {
  notifications: NotificationItem[];
  unreadCount: number;
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  markAsRead: (notificationIds: string[]) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  loadMore: () => Promise<void>;
  refetch: () => Promise<void>;
}

export function useNotifications(options: UseNotificationsOptions = {}): UseNotificationsReturn {
  const { pollInterval = 30000, enabled = true } = options;

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = useCallback(
    async (cursor?: string, append = false) => {
      if (!enabled) return;

      try {
        setIsLoading(true);
        setError(null);

        const params = new URLSearchParams();
        params.set("limit", "20");
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/api/notifications?${params.toString()}`);
        const data = await res.json();

        if (data.success) {
          const result: NotificationsListData = data.data;

          if (append) {
            setNotifications((prev) => [...prev, ...result.notifications]);
          } else {
            setNotifications(result.notifications);
          }

          setUnreadCount(result.unreadCount);
          setHasMore(result.hasMore);
          setNextCursor(result.nextCursor);
        } else {
          setError(data.error || "Failed to fetch notifications");
        }
      } catch (err) {
        console.error("Error fetching notifications:", err);
        setError("Failed to fetch notifications");
      } finally {
        setIsLoading(false);
      }
    },
    [enabled]
  );

  // Initial fetch and polling
  useEffect(() => {
    if (!enabled) return;

    // Initial fetch
    fetchNotifications();

    // Set up polling
    const intervalId = setInterval(() => {
      fetchNotifications();
    }, pollInterval);

    return () => clearInterval(intervalId);
  }, [enabled, pollInterval, fetchNotifications]);
  useFeedbackAgentRefresh("notifications", fetchNotifications, enabled);

  const markAsRead = useCallback(async (notificationIds: string[]) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_read",
          notificationIds,
        }),
      });

      const data = await res.json();
      if (data.success) {
        // Optimistic update
        setNotifications((prev) =>
          prev.map((n) =>
            notificationIds.includes(n.id)
              ? { ...n, isRead: true, readAt: new Date().toISOString() }
              : n
          )
        );
        setUnreadCount((prev) => Math.max(0, prev - notificationIds.length));
      }
    } catch (err) {
      console.error("Error marking notifications as read:", err);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });

      const data = await res.json();
      if (data.success) {
        // Optimistic update
        setNotifications((prev) =>
          prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
        );
        setUnreadCount(0);
      }
    } catch (err) {
      console.error("Error marking all notifications as read:", err);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!hasMore || !nextCursor || isLoading) return;
    await fetchNotifications(nextCursor, true);
  }, [hasMore, nextCursor, isLoading, fetchNotifications]);

  const refetch = useCallback(async () => {
    await fetchNotifications();
  }, [fetchNotifications]);

  return {
    notifications,
    unreadCount,
    hasMore,
    isLoading,
    error,
    markAsRead,
    markAllAsRead,
    loadMore,
    refetch,
  };
}

/**
 * Hook for fetching and updating notification preferences
 */
export function useNotificationPreferences() {
  const [preferences, setPreferences] = useState<{
    inAppEnabled: boolean;
    emailEnabled: boolean;
    statusChanges: boolean;
    newComments: boolean;
    staffReplies: boolean;
    mentions: boolean;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPreferences = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const res = await fetch("/api/notifications/preferences");
      const data = await res.json();

      if (data.success) {
        setPreferences(data.data);
      } else {
        setError(data.error || "Failed to fetch preferences");
      }
    } catch (err) {
      console.error("Error fetching notification preferences:", err);
      setError("Failed to fetch preferences");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPreferences();
  }, [fetchPreferences]);

  const updatePreferences = useCallback(
    async (updates: Partial<typeof preferences>) => {
      if (!preferences) return;

      try {
        setIsSaving(true);
        setError(null);

        const res = await fetch("/api/notifications/preferences", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });

        const data = await res.json();

        if (data.success) {
          setPreferences(data.data);
          return true;
        } else {
          setError(data.error || "Failed to update preferences");
          return false;
        }
      } catch (err) {
        console.error("Error updating notification preferences:", err);
        setError("Failed to update preferences");
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [preferences]
  );

  return {
    preferences,
    isLoading,
    isSaving,
    error,
    updatePreferences,
    refetch: fetchPreferences,
  };
}
