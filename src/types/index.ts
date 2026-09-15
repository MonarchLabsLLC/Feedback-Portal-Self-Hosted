import { z } from "zod";
import {
  IssueType,
  IssueStatus,
  IssueClassification,
  UserRole,
  StorageProvider,
  IssueEventType,

  NotificationType,
  ChangelogCategory,




} from "@/generated/prisma/client";

export type { TeamMember } from "@/generated/prisma/client";

// Re-export Prisma enums for convenience
export {
  IssueType,
  IssueStatus,
  IssueClassification,
  UserRole,
  StorageProvider,
  IssueEventType,

  NotificationType,
  ChangelogCategory,




};

// =============================================================================
// ZOD SCHEMAS
// =============================================================================

// Issue schemas
export const createIssueSchema = z.object({
  appId: z.string().min(1, "App is required"),

  type: z.nativeEnum(IssueType),
  title: z.string().min(5, "Title must be at least 5 characters").max(200, "Title must be less than 200 characters"),
  body: z.string().min(20, "Description must be at least 20 characters").max(10000, "Description must be less than 10000 characters"),
});

export const updateIssueSchema = z.object({
  title: z.string().min(5).max(200).optional(),
  body: z.string().min(20).max(10000).optional(),
  type: z.nativeEnum(IssueType).optional(),
});

export const updateIssueStatusSchema = z.object({
  status: z.nativeEnum(IssueStatus),
});

export const mergeIssuesSchema = z.object({
  duplicateIssueId: z.string().min(1, "Duplicate issue ID is required"),
});

// Comment schemas
export const createCommentSchema = z.object({
  body: z.string().min(1, "Comment cannot be empty").max(5000, "Comment must be less than 5000 characters"),
});

// Query schemas
export const issueQuerySchema = z.object({
  search: z.string().optional(),
  appId: z.string().optional(),
  type: z.nativeEnum(IssueType).optional(),
  status: z.string().optional(), // Supports single or comma-separated statuses
  excludeStatus: z.string().optional(), // Comma-separated statuses to exclude
  assignedTo: z.string().optional(), // Team member ID, "unassigned", or omitted for all
  myTickets: z.coerce.boolean().optional(),
  sort: z.enum(["hot", "upvotes", "new", "app-asc", "app-desc"]).default("upvotes"),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export const similarityQuerySchema = z.object({
  title: z.string().min(3),
  body: z.string().optional(),
  appId: z.string().optional(),
  includeRecentlyClosed: z.boolean().optional().default(false),
  closedWithinHours: z.number().int().positive().max(168).optional().default(48), // Max 1 week
});

// AI Rewrite schema
export const rewriteIssueSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  type: z.nativeEnum(IssueType).optional(),
  appSlug: z.string().optional(),
});

// Upload schemas
export const presignUploadSchema = z.object({
  fileName: z.string().min(1),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]),
  sizeBytes: z.number().int().positive().max(10 * 1024 * 1024), // 10MB max
});

export const confirmUploadSchema = z.object({
  storageKey: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  widthPx: z.number().int().positive().optional(),
  heightPx: z.number().int().positive().optional(),
  issueId: z.string().optional(),
  commentId: z.string().optional(),
});

// Team member schemas
export const createTeamMemberSchema = z.object({
  name: z.string().min(1, "Name is required").max(50, "Name must be less than 50 characters"),
});

export const updateTeamMemberSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

// =============================================================================
// CHANGELOG SCHEMAS
// =============================================================================

export const changelogQuerySchema = z.object({
  category: z.enum(["all", "bug_fix", "new_feature"]).default("all"),
  appId: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(200).default(50),
});

export const updateChangelogEntrySchema = z.object({
  narrative: z.string().min(1).max(2000).optional(),
  title: z.string().min(1).max(200).optional(),
  isPublished: z.boolean().optional(),
});

export const generateChangelogSchema = z.object({
  issueId: z.string().min(1),
});

// =============================================================================
// NOTIFICATION SCHEMAS
// =============================================================================

// Notification preferences schema (for updating global preferences)
export const notificationPreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),


  statusChanges: z.boolean().optional(),
  newComments: z.boolean().optional(),
  staffReplies: z.boolean().optional(),
  mentions: z.boolean().optional(),
});

// Mark notifications as read schema
export const markNotificationsReadSchema = z.object({
  action: z.enum(["mark_read", "mark_all_read"]),
  notificationIds: z.array(z.string()).optional(),
}).refine(
  (data) => data.action === "mark_all_read" || (data.notificationIds && data.notificationIds.length > 0),
  { message: "notificationIds required when action is mark_read" }
);

// Watcher preferences schema (for per-issue notification settings)
export const watcherPreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),

});

// Notification query schema
export const notificationQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(20),
  cursor: z.string().optional(),
  unreadOnly: z.coerce.boolean().default(false),
});

// =============================================================================
// TYPESCRIPT TYPES
// =============================================================================

export type CreateIssueInput = z.infer<typeof createIssueSchema>;



export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
export type UpdateIssueStatusInput = z.infer<typeof updateIssueStatusSchema>;
export type MergeIssuesInput = z.infer<typeof mergeIssuesSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type IssueQueryInput = z.infer<typeof issueQuerySchema>;
export type SimilarityQueryInput = z.infer<typeof similarityQuerySchema>;
export type RewriteIssueInput = z.infer<typeof rewriteIssueSchema>;
export type PresignUploadInput = z.infer<typeof presignUploadSchema>;
export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;

export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;
export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;
export type WatcherPreferencesInput = z.infer<typeof watcherPreferencesSchema>;
export type NotificationQueryInput = z.infer<typeof notificationQuerySchema>;


export type CreateTeamMemberInput = z.infer<typeof createTeamMemberSchema>;
export type UpdateTeamMemberInput = z.infer<typeof updateTeamMemberSchema>;
export type ChangelogQueryInput = z.infer<typeof changelogQuerySchema>;
export type UpdateChangelogEntryInput = z.infer<typeof updateChangelogEntrySchema>;
export type GenerateChangelogInput = z.infer<typeof generateChangelogSchema>;

// API Response types
export type ApiResponse<T> = {
  success: true;
  data: T;
} | {
  success: false;
  error: string;
  details?: unknown;
};

// Attachment type
export type AttachmentInfo = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

// Issue with computed fields for API responses
export type IssueWithDetails = {
  id: string;
  tenantId: string;
  appId: string;

  type: IssueType;
  status: IssueStatus;
  title: string;
  body: string;
  createdByUserId: string;
  canonicalIssueId: string | null;
  assignedToMemberId: string | null;
  classification: IssueClassification;
  isHidden: boolean;
  isLocked: boolean;
  isReviewed: boolean;
  reviewedAt: Date | null;
  reviewedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
  // Computed
  votesCount: number;
  commentsCount: number;
  watchersCount: number;
  hasVoted: boolean;
  isWatching: boolean;
  // Relations
  app: {
    id: string;
    slug: string;
    displayName: string;
  };
  createdBy: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  };
  assignedTo?: {
    id: string;
    name: string;
  } | null;
  attachments?: AttachmentInfo[];

};

// Similar issue result
export type SimilarIssue = {
  id: string;
  title: string;
  type: IssueType;
  status: IssueStatus;
  votesCount: number;
  similarity: number; // 0-1 score
  matchType: "lexical" | "semantic" | "both";
  app: {
    slug: string;
    displayName: string;
  };
};

// Kanban board item (lighter weight than IssueWithDetails)
export type IssueListItem = {
  id: string;
  title: string;
  type: IssueType;
  status: IssueStatus;
  isHidden: boolean;
  isLocked: boolean;
  isReviewed: boolean;
  createdAt: string;
  app: {
    slug: string;
    displayName: string;
  };
  createdBy: {
    name: string | null;
    email: string;
  };
  assignedTo?: {
    id: string;
    name: string;
  } | null;
  _count: {
    votes: number;
    comments: number;
  };
  hasVoted?: boolean;
};

// =============================================================================
// NOTIFICATION TYPES
// =============================================================================

// Notification preferences response type
export type NotificationPreferencesData = {
  id: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  statusChanges: boolean;
  newComments: boolean;
  staffReplies: boolean;
  mentions: boolean;
};

// Single notification response type
export type NotificationItem = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  issue?: {
    id: string;
    title: string;
  } | null;
  actor?: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  } | null;
};

// Notifications list response type
export type NotificationsListData = {
  notifications: NotificationItem[];
  unreadCount: number;
  hasMore: boolean;
  nextCursor?: string;
};

// Watcher with channel preferences
export type WatcherWithPreferences = {
  issueId: string;
  userId: string;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  createdAt: string;
};

// =============================================================================
// CHANGELOG TYPES
// =============================================================================

export type ChangelogEntryWithDetails = {
  id: string;
  issueId: string;
  title: string;
  narrative: string;
  adminCloseoutNote: string | null;
  category: ChangelogCategory;
  shippedAt: string;
  app: {
    id: string;
    slug: string;
    displayName: string;
  };
  issue: {
    id: string;
    type: IssueType;
    votesCount: number;
    commentsCount: number;
  };
};

export type ChangelogWeekGroup = {
  weekStart: string;
  weekLabel: string;
  entries: ChangelogEntryWithDetails[];
};

export type ChangelogListData = {
  entries: ChangelogEntryWithDetails[];
  total: number;
  page: number;
  totalPages: number;
};
