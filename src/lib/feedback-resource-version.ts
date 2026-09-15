import { createHash } from "node:crypto";

export const feedbackIssueVersionSelect = {
  id: true,
  updatedAt: true,
  status: true,
  canonicalIssueId: true,
  assignedToMemberId: true,
  classification: true,
  votes: { select: { userId: true } },
  watchers: {
    select: {
      userId: true,
      inAppEnabled: true,
      emailEnabled: true,
    },
  },
  comments: { select: { id: true, updatedAt: true } },
  internalNotes: { select: { id: true, updatedAt: true } },
  app: { select: { id: true, updatedAt: true, isActive: true } },
  assignedTo: { select: { id: true, updatedAt: true, isActive: true } },
} as const;

export type FeedbackIssueVersion = {
  id: string;
  updatedAt: string;
  status: string;
  canonicalIssueId: string | null;
  assignedToMemberId: string | null;
  classification: string;
  relatedResourceHash: string;
};
type VersionRow = Omit<
  FeedbackIssueVersion,
  "updatedAt" | "relatedResourceHash"
> & {
  updatedAt: Date;
  votes: unknown[];
  watchers: unknown[];
  comments: unknown[];
  internalNotes: unknown[];
  app: unknown;
  assignedTo: unknown;
};
export function toFeedbackIssueVersion(row: VersionRow): FeedbackIssueVersion {
  const related = {
    votes: row.votes.map((item) => JSON.stringify(item)).sort(),
    watchers: row.watchers.map((item) => JSON.stringify(item)).sort(),
    comments: row.comments.map((item) => JSON.stringify(item)).sort(),
    internalNotes: row.internalNotes.map((item) => JSON.stringify(item)).sort(),
    app: row.app,
    assignedTo: row.assignedTo,
  };
  return {
    id: row.id,
    updatedAt: row.updatedAt.toISOString(),
    status: row.status,
    canonicalIssueId: row.canonicalIssueId,
    assignedToMemberId: row.assignedToMemberId,
    classification: row.classification,
    relatedResourceHash: createHash("sha256")
      .update(JSON.stringify(related))
      .digest("hex"),
  };
}
