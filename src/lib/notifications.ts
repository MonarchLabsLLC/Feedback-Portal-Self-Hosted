/**
 * Notification Utilities
 *
 * Re-exports notification functions from the notification service.
 * This file provides backward compatibility with existing code while
 * the new comprehensive notification service is used under the hood.
 */

export {
  notifyStatusChange,
  notifyNewComment,
  notifyHelpdeskReply,
  notifyMention,
  notifyIssueMerged,
  notifyIssueShipped,
  createNotifications,
  getOrCreateNotificationPreferences,
} from "@/lib/notification-service";
