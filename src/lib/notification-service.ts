/**
 * Notification Service
 *
 * Central service for creating and dispatching notifications across multiple channels:
 * - In-App Notifications (stored in database)
 * - Email (via Resend)
 *
 * Respects user preferences at both global and per-issue (watcher) levels.
 */

import { db } from "@/lib/db";
import { NotificationType } from "@/generated/prisma/client";
import { sendNotificationEmail } from "@/lib/email";
import {
  generateShippedStatusEmail,
  generateStatusChangeEmail,
  generateNewCommentEmail,
  isEmailConfigured,
  sendEmail,
  shouldSendShippedStatusEmail,
  type EmailMessage,
} from "@/lib/email";

export interface CreateNotificationParams {
  tenantId: string;
  recipientUserIds: string[];
  excludeUserId?: string; // Actor to exclude from notifications
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  issueId?: string;
  commentId?: string;
  actorId?: string;
  emailTemplate?: (recipientName: string) => EmailMessage;
}

interface UserWithPreferences {
  id: string;
  email: string;
  name: string | null;
  notificationPreference: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
    statusChanges: boolean;
    newComments: boolean;
    staffReplies: boolean;
    mentions: boolean;
  } | null;
}

interface WatcherPreferences {
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
}

/**
 * Map NotificationType to preference field name
 */
function getEventPreferenceField(type: NotificationType): keyof Pick<
  NonNullable<UserWithPreferences["notificationPreference"]>,
  "statusChanges" | "newComments" | "staffReplies" | "mentions"
> | null {
  switch (type) {
    case "status_change":
      return "statusChanges";
    case "new_comment":
      return "newComments";
    case "staff_reply":
      return "staffReplies";
    case "mention":
      return "mentions";
    default:
      return null; // issue_merged, issue_shipped - always notify
  }
}

/**
 * Check if user wants this type of notification based on their global preferences
 */
function shouldNotifyForEventType(
  prefs: UserWithPreferences["notificationPreference"],
  type: NotificationType
): boolean {
  if (!prefs) return true; // Default to notifying if no preferences set

  const field = getEventPreferenceField(type);
  if (!field) return true; // Always notify for merged/shipped

  return prefs[field];
}

/**
 * Get effective channel preferences for a user on a specific issue
 * Watcher preferences override global preferences when present
 */
function getEffectiveChannelPreferences(
  globalPrefs: UserWithPreferences["notificationPreference"],
  watcherPrefs?: WatcherPreferences
): { inApp: boolean; email: boolean } {
  // Defaults if no preferences exist
  const defaults = {
    inApp: true,
    email: true,

  };

  if (!globalPrefs) {
    return watcherPrefs
      ? {
          inApp: watcherPrefs.inAppEnabled,
          email: watcherPrefs.emailEnabled,
        }
      : defaults;
  }

  // Use watcher preferences if available, otherwise global preferences
  return {
    inApp: watcherPrefs ? watcherPrefs.inAppEnabled : globalPrefs.inAppEnabled,
    email: watcherPrefs ? watcherPrefs.emailEnabled : globalPrefs.emailEnabled,
  };
}

/**
 * Create notifications for multiple users across all channels
 * This is the main entry point for sending notifications
 */
export async function createNotifications(params: CreateNotificationParams): Promise<{
  inAppCreated: number;
  emailsSent: number;

}> {
  const {
    tenantId,
    recipientUserIds,
    excludeUserId,
    type,
    title,
    body,
    link,
    issueId,
    commentId,
    actorId,
    emailTemplate,
  } = params;

  // Filter out excluded user
  const targetUserIds = excludeUserId
    ? recipientUserIds.filter((id) => id !== excludeUserId)
    : recipientUserIds;

  if (targetUserIds.length === 0) {
    return { inAppCreated: 0, emailsSent: 0 };
  }

  // Fetch user preferences
  const users = await db.user.findMany({
    where: {
      id: { in: targetUserIds },
      tenantId,
    },
    select: {
      id: true,
      email: true,
      name: true,
      notificationPreference: {
        select: {
          inAppEnabled: true,
          emailEnabled: true,
          statusChanges: true,
          newComments: true,
          staffReplies: true,
          mentions: true,
        },
      },
    },
  });

  // Fetch watcher preferences if issueId is provided
  let watcherPrefsMap: Map<string, WatcherPreferences> = new Map();
  if (issueId) {
    const watchers = await db.watcher.findMany({
      where: {
        issueId,
        userId: { in: targetUserIds },
        issue: { tenantId },
      },
      select: {
        userId: true,
        inAppEnabled: true,
        emailEnabled: true,
      },
    });
    watcherPrefsMap = new Map(watchers.map((w) => [w.userId, w]));
  }

  let inAppCreated = 0;
  let emailsSent = 0;


  // Process each user
  const inAppNotifications: Array<{
    userId: string;
    tenantId: string;
    type: NotificationType;
    title: string;
    body: string;
    link: string | null;
    issueId: string | null;
    commentId: string | null;
    actorId: string | null;
  }> = [];

  const emailPromises: Promise<void>[] = [];


  for (const user of users) {
    // Check if user wants this type of notification
    if (!shouldNotifyForEventType(user.notificationPreference, type)) {
      continue;
    }

    const watcherPrefs = watcherPrefsMap.get(user.id);
    const channels = getEffectiveChannelPreferences(
      user.notificationPreference,
      watcherPrefs
    );

    // In-App Notification
    if (channels.inApp) {
      inAppNotifications.push({
        userId: user.id,
        tenantId,
        type,
        title,
        body,
        link: link || (issueId ? `/issues/${issueId}` : null),
        issueId: issueId || null,
        commentId: commentId || null,
        actorId: actorId || null,
      });
    }

    // Email Notification
    if (channels.email && emailTemplate && isEmailConfigured() && issueId) {
      const email = emailTemplate(user.name || user.email.split("@")[0]);
      emailPromises.push(
        sendEmail({
          to: user.email,
          ...email,
        }).then((sent) => {
          if (sent) emailsSent++;
          else throw new Error("Notification email was not delivered");
        })
      );
    }


  }

  // Batch create in-app notifications
  if (inAppNotifications.length > 0) {
    await db.notification.createMany({
      data: inAppNotifications,
    });
    inAppCreated = inAppNotifications.length;
  }

  // Send email in parallel
  const deliveries = await Promise.allSettled(emailPromises);
  if (deliveries.some((delivery) => delivery.status === "rejected")) {
    throw new Error("Some notification emails were not delivered");
  }

  return { inAppCreated, emailsSent };
}

/**
 * Notify watchers of a status change
 */
export async function notifyStatusChange(params: {
  issueId: string;
  tenantId: string;
  actorUserId: string;
  oldStatus: string;
  newStatus: string;
}): Promise<void> {
  const { issueId, tenantId, actorUserId, oldStatus, newStatus } = params;

  // Get watchers for this issue
  const watchers = await db.watcher.findMany({
    where: { issueId, issue: { tenantId } },
    select: { userId: true },
  });

  // Also notify the issue creator
  const issue = await db.issue.findFirst({
    where: { id: issueId, tenantId },
    select: { createdByUserId: true, title: true },
  });

  const recipientUserIds = [
    ...watchers.map((w) => w.userId),
    issue?.createdByUserId,
  ].filter((id): id is string => !!id);

  // Deduplicate
  const uniqueRecipients = [...new Set(recipientUserIds)];

  const statusLabels: Record<string, string> = {
    open: "Open",
    investigating: "Investigating",
    planned: "Planned",
    in_progress: "In Progress",
    shipped: "Shipped",
    wont_fix: "Won't Fix",
  };

  await createNotifications({
    tenantId,
    recipientUserIds: uniqueRecipients,
    excludeUserId: actorUserId,
    type: "status_change",
    title: "Status Updated",
    body: `Issue status changed from "${statusLabels[oldStatus] || oldStatus}" to "${statusLabels[newStatus] || newStatus}"`,
    issueId,
    actorId: actorUserId,
    emailTemplate: shouldSendShippedStatusEmail(newStatus)
      ? (recipientName) => generateShippedStatusEmail({
          recipientName,
          issueTitle: issue?.title || "Your feedback",
          issueId,
        })
      : (recipientName) => generateStatusChangeEmail({ recipientName, issueTitle: issue?.title || "Your feedback", issueId, oldStatus, newStatus }),
  });
}

/**
 * Notify watchers of a new comment
 */
export async function notifyNewComment(params: {
  issueId: string;
  tenantId: string;
  commentId: string;
  commenterId: string;
  commenterName: string;
  commentBody: string;
  isStaffReply: boolean;
}): Promise<void> {
  const { issueId, tenantId, commentId, commenterId, commenterName, commentBody, isStaffReply } = params;

  // Get watchers for this issue
  const watchers = await db.watcher.findMany({
    where: { issueId, issue: { tenantId } },
    select: { userId: true },
  });

  // Also notify the issue creator
  const issue = await db.issue.findFirst({
    where: { id: issueId, tenantId },
    select: { createdByUserId: true, title: true },
  });

  const recipientUserIds = [
    ...watchers.map((w) => w.userId),
    issue?.createdByUserId,
  ].filter((id): id is string => !!id);

  const uniqueRecipients = [...new Set(recipientUserIds)];

  const truncatedBody = commentBody.length > 150
    ? commentBody.substring(0, 147) + "..."
    : commentBody;

  await createNotifications({
    tenantId,
    recipientUserIds: uniqueRecipients,
    excludeUserId: commenterId,
    type: isStaffReply ? "staff_reply" : "new_comment",
    title: isStaffReply ? "Staff Reply" : "New Comment",
    body: `${commenterName}: "${truncatedBody}"`,
    issueId,
    commentId,
    actorId: commenterId,
    emailTemplate: (recipientName) => generateNewCommentEmail({ recipientName, issueTitle: issue?.title || "Your feedback", issueId, commenterName, commentBody, isStaffReply }),
  });
}

/**
 * Notify issue creator of a helpdesk reply from staff
 */
export async function notifyHelpdeskReply(params: {
  issueId: string;
  tenantId: string;
  commentId: string;
  staffUserId: string;
  staffName: string;
  replyBody: string;
  creatorUserId: string;
  sendEmail: boolean;
}): Promise<void> {
  const { issueId, tenantId, commentId, staffUserId, staffName, replyBody, creatorUserId, sendEmail } = params;

  const truncatedBody = replyBody.length > 150
    ? replyBody.substring(0, 147) + "..."
    : replyBody;

  // Always create in-app notification for the creator
  await createNotifications({
    tenantId,
    recipientUserIds: [creatorUserId],
    excludeUserId: staffUserId,
    type: "staff_reply",
    title: "Helpdesk Reply",
    body: `${staffName}: "${truncatedBody}"`,
    issueId,
    commentId,
    actorId: staffUserId,
  });

  // Send email if requested
  if (sendEmail) {
    const user = await db.user.findFirst({
      where: { id: creatorUserId, tenantId },
      select: { email: true, name: true },
    });

    if (user) {
      const issue = await db.issue.findFirst({
        where: { id: issueId, tenantId },
        select: { title: true },
      });

      if (isEmailConfigured()) {
        const emailResult = await sendNotificationEmail({
          to: user.email,
          userName: user.name || user.email.split("@")[0],
          issueTitle: issue?.title || "Your helpdesk ticket",
          issueId,
          notificationType: "staff_reply",
          details: `Staff reply: ${replyBody}`,
        });
        if (!emailResult.success) throw new Error("Helpdesk email was not delivered");
      } else {
        throw new Error("Optional email delivery is not configured");
      }
    }
  }
}

/**
 * Notify user when mentioned (future feature)
 */
export async function notifyMention(params: {
  issueId: string;
  tenantId: string;
  mentionedUserId: string;
  mentionerUserId: string;
  mentionerName: string;
  context: string;
}): Promise<void> {
  const { issueId, tenantId, mentionedUserId, mentionerUserId, mentionerName, context } = params;

  await createNotifications({
    tenantId,
    recipientUserIds: [mentionedUserId],
    excludeUserId: mentionerUserId,
    type: "mention",
    title: "You were mentioned",
    body: `${mentionerName} mentioned you: "${context}"`,
    issueId,
    actorId: mentionerUserId,
  });
}

/**
 * Notify when issues are merged
 */
export async function notifyIssueMerged(params: {
  duplicateIssueId: string;
  canonicalIssueId: string;
  tenantId: string;
  actorUserId: string;
}): Promise<void> {
  const { duplicateIssueId, canonicalIssueId, tenantId, actorUserId } = params;

  // Notify watchers of the duplicate issue
  const watchers = await db.watcher.findMany({
    where: { issueId: duplicateIssueId, issue: { tenantId }, user: { tenantId } },
    select: { userId: true },
  });

  const duplicateIssue = await db.issue.findFirst({
    where: { id: duplicateIssueId, tenantId },
    select: { createdByUserId: true, title: true },
  });

  const canonicalIssue = await db.issue.findFirst({
    where: { id: canonicalIssueId, tenantId },
    select: { title: true },
  });

  const recipientUserIds = [
    ...watchers.map((w) => w.userId),
    duplicateIssue?.createdByUserId,
  ].filter((id): id is string => !!id);

  const uniqueRecipients = [...new Set(recipientUserIds)];

  await createNotifications({
    tenantId,
    recipientUserIds: uniqueRecipients,
    excludeUserId: actorUserId,
    type: "issue_merged",
    title: "Issue Merged",
    body: `Your issue has been merged into "${canonicalIssue?.title || "another issue"}"`,
    issueId: canonicalIssueId, // Link to the canonical issue
    link: `/issues/${canonicalIssueId}`,
    actorId: actorUserId,
  });
}

/**
 * Notify when an issue is shipped
 */
export async function notifyIssueShipped(params: {
  issueId: string;
  tenantId: string;
  actorUserId: string;
}): Promise<void> {
  const { issueId, tenantId, actorUserId } = params;

  // Get all watchers and voters
  const [watchers, votes, issue] = await Promise.all([
    db.watcher.findMany({
      where: { issueId, issue: { tenantId }, user: { tenantId } },
      select: { userId: true },
    }),
    db.issueVote.findMany({
      where: { issueId, issue: { tenantId }, user: { tenantId } },
      select: { userId: true },
    }),
    db.issue.findFirst({
      where: { id: issueId, tenantId },
      select: { createdByUserId: true, title: true },
    }),
  ]);

  const recipientUserIds = [
    ...watchers.map((w) => w.userId),
    ...votes.map((v) => v.userId),
    issue?.createdByUserId,
  ].filter((id): id is string => !!id);

  const uniqueRecipients = [...new Set(recipientUserIds)];

  await createNotifications({
    tenantId,
    recipientUserIds: uniqueRecipients,
    excludeUserId: actorUserId,
    type: "issue_shipped",
    title: "Issue Shipped!",
    body: `Great news! The feature/fix you requested has been shipped.`,
    issueId,
    actorId: actorUserId,
  });
}

/**
 * Get or create notification preferences for a user
 */
export async function getOrCreateNotificationPreferences(
  userId: string,
  tenantId: string
) {
  let prefs = await db.notificationPreference.findUnique({
    where: { userId },
  });

  if (!prefs) {
    prefs = await db.notificationPreference.create({
      data: {
        userId,
        tenantId,
        inAppEnabled: true,
        emailEnabled: true,
        statusChanges: true,
        newComments: true,
        staffReplies: true,
        mentions: true,
      },
    });
  }

  return prefs;
}
