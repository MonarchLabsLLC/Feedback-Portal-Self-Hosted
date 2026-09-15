import { db } from "@/lib/db";
import type { IssueWithDetails } from "@/types";

export async function getFeedbackIssueDetails(
  tenantId: string,
  userId: string,
  issueId: string,
): Promise<IssueWithDetails | null> {
  const issue = await db.issue.findFirst({
    where: { id: issueId, tenantId },
    include: {
      app: { select: { id: true, slug: true, displayName: true } },
      createdBy: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
      assignedTo: { select: { id: true, name: true } },
      _count: { select: { votes: true, comments: true, watchers: true } },
      votes: { where: { userId }, select: { userId: true } },
      watchers: { where: { userId }, select: { userId: true } },
      attachments: {
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!issue) return null;
  return {
    id: issue.id,
    tenantId: issue.tenantId,
    appId: issue.appId,
    type: issue.type,
    status: issue.status,
    title: issue.title,
    body: issue.body,
    createdByUserId: issue.createdByUserId,
    canonicalIssueId: issue.canonicalIssueId,
    assignedToMemberId: issue.assignedToMemberId,
    classification: issue.classification,
    isHidden: issue.isHidden,
    isLocked: issue.isLocked,
    isReviewed: issue.isReviewed,
    reviewedAt: issue.reviewedAt,
    reviewedByUserId: issue.reviewedByUserId,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
    votesCount: issue._count.votes,
    commentsCount: issue._count.comments,
    watchersCount: issue._count.watchers,
    hasVoted: issue.votes.length > 0,
    isWatching: issue.watchers.length > 0,
    app: issue.app,
    createdBy: issue.createdBy,
    assignedTo: issue.assignedTo,
    attachments: issue.attachments.map((attachment) => ({
      ...attachment,
      createdAt: attachment.createdAt.toISOString(),
    })),
  };
}
