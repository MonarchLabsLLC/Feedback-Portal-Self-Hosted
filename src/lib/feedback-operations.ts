import {
  IssueClassification,
  IssueEventType,
  type IssueStatus,
  type IssueType,
  type Prisma,
  type UserRole,
} from "@/generated/prisma/client";
import { generateAndSaveChangelogEntry } from "@/lib/ai/changelog-narrative";
import { db } from "@/lib/db";
import {
  notifyHelpdeskReply,
  notifyIssueMerged,
  notifyNewComment,
  notifyStatusChange,
} from "@/lib/notifications";
import {
  feedbackIssueVersionSelect,
  toFeedbackIssueVersion,
  type FeedbackIssueVersion,
} from "./feedback-resource-version";
import { isEmailConfigured } from "./email";

export type FeedbackOperationActor = {
  userId: string;
  tenantId: string;
  email: string;
  name: string | null;
  role: UserRole;
};

export type FeedbackIssuePatch = {
  title?: string;
  body?: string;
  type?: IssueType;
  status?: IssueStatus;
  classification?: IssueClassification;
  assignedToMemberId?: string | null;
  isHidden?: boolean;
  isLocked?: boolean;
  isReviewed?: boolean;
};

type NotificationEffect = () => Promise<void>;
export class FeedbackOperationError extends Error {}
export class StaleFeedbackResourceError extends FeedbackOperationError {}
const isStaffActor = (actor: FeedbackOperationActor) =>
  ["support", "admin", "superadmin"].includes(actor.role);

async function lockFeedbackIssue(
  tx: Prisma.TransactionClient,
  actor: FeedbackOperationActor,
  issueId: string,
  expectedUpdatedAt?: string | FeedbackIssueVersion,
) {
  await tx.$queryRaw`SELECT id FROM issues WHERE id = ${issueId} AND tenant_id = ${actor.tenantId} FOR UPDATE`;
  const issue = await tx.issue.findFirst({
    where: { id: issueId, tenantId: actor.tenantId },
    select: feedbackIssueVersionSelect,
  });
  if (!issue) throw new FeedbackOperationError("Issue not found");
  const expectedTimestamp =
    typeof expectedUpdatedAt === "string"
      ? expectedUpdatedAt
      : expectedUpdatedAt?.updatedAt;
  if (expectedTimestamp && issue.updatedAt.toISOString() !== expectedTimestamp)
    throw new StaleFeedbackResourceError("Issue changed after preview");
  if (
    expectedUpdatedAt &&
    typeof expectedUpdatedAt !== "string" &&
    toFeedbackIssueVersion(issue).relatedResourceHash !==
      expectedUpdatedAt.relatedResourceHash
  )
    throw new StaleFeedbackResourceError(
      "Issue votes, watchers, messages, application, or assignee changed after preview",
    );
  return issue;
}

export async function createFeedbackIssue(
  actor: FeedbackOperationActor,
  input: {
    appId: string;

    type: IssueType;
    title: string;
    body: string;
  },
  expectedAppUpdatedAt?: string,
) {
  const app = await db.app.findFirst({
    where: { id: input.appId, isActive: true },
    select: { id: true, displayName: true, updatedAt: true },
  });
  if (!app)
    throw new FeedbackOperationError("Application not found or inactive");
  const issue = await db.$transaction(async (tx) => {
    const currentApp = await tx.app.findFirst({
      where: { id: app.id, isActive: true },
      select: { updatedAt: true },
    });
    if (
      !currentApp ||
      (expectedAppUpdatedAt &&
        currentApp.updatedAt.toISOString() !== expectedAppUpdatedAt)
    )
      throw new StaleFeedbackResourceError("Application changed after preview");
    const created = await tx.issue.create({
      data: {
        tenantId: actor.tenantId,
        createdByUserId: actor.userId,
        appId: app.id,

        type: input.type,
        title: input.title,
        body: input.body,
      },
      include: {
        app: { select: { id: true, slug: true, displayName: true } },
        createdBy: {
          select: { id: true, name: true, email: true, avatarUrl: true },
        },

      },
    });
    await tx.watcher.create({
      data: { issueId: created.id, userId: actor.userId },
    });
    await tx.issueEvent.create({
      data: {
        issueId: created.id,
        tenantId: actor.tenantId,
        actorUserId: actor.userId,
        type: IssueEventType.status_changed,
        payload: { from: null, to: "open" },
      },
    });
    return created;
  });
  return {
    issue,
    notificationEffects: [] as NotificationEffect[],
  };
}

export async function updateFeedbackIssue(
  actor: FeedbackOperationActor,
  issueId: string,
  patch: FeedbackIssuePatch,
  expectedUpdatedAt?: string | FeedbackIssueVersion,
  txOverride?: Prisma.TransactionClient,
) {
  const client = txOverride ?? db;
  const existing = await client.issue.findFirst({
    where: { id: issueId, tenantId: actor.tenantId },
  });
  if (!existing) throw new FeedbackOperationError("Issue not found");
  const isAdmin = actor.role === "admin" || actor.role === "superadmin";
  if (
    (patch.title !== undefined || patch.body !== undefined) &&
    !isAdmin &&
    existing.createdByUserId !== actor.userId
  )
    throw new FeedbackOperationError(
      "You do not have permission to edit this issue",
    );
  if (
    patch.type !== undefined &&
    !isStaffActor(actor) &&
    !isAdmin &&
    existing.createdByUserId !== actor.userId
  )
    throw new FeedbackOperationError(
      "You do not have permission to edit this issue",
    );
  if (
    Object.keys(patch).some(
      (key) => !["title", "body", "type"].includes(key),
    ) &&
    !isStaffActor(actor)
  )
    throw new FeedbackOperationError(
      "Staff access is required for workflow changes",
    );
  if (existing.isLocked && !isAdmin && !isStaffActor(actor))
    throw new FeedbackOperationError("Issue is locked");
  const updateData: Prisma.IssueUpdateInput = {};
  const events: Array<{
    type: IssueEventType;
    payload: Prisma.InputJsonValue;
  }> = [];

  if (patch.title !== undefined && patch.title !== existing.title)
    updateData.title = patch.title;
  if (patch.body !== undefined && patch.body !== existing.body)
    updateData.body = patch.body;
  if (patch.type !== undefined && patch.type !== existing.type)
    updateData.type = patch.type;
  if (
    patch.assignedToMemberId !== undefined &&
    patch.assignedToMemberId !== existing.assignedToMemberId
  ) {
    if (patch.assignedToMemberId) {
      const member = await client.teamMember.findFirst({
        where: {
          id: patch.assignedToMemberId,
          tenantId: actor.tenantId,
          isActive: true,
        },
        select: { id: true, name: true },
      });
      if (!member)
        throw new FeedbackOperationError("Team member not found or inactive");
      updateData.assignedTo = { connect: { id: member.id } };
      events.push({
        type: IssueEventType.assigned,
        payload: { memberId: member.id, memberName: member.name },
      });
    } else {
      updateData.assignedTo = { disconnect: true };
      events.push({
        type: IssueEventType.unassigned,
        payload: { previousMemberId: existing.assignedToMemberId },
      });
    }
  }
  if (patch.status !== undefined && patch.status !== existing.status) {
    updateData.status = patch.status;
    events.push({
      type: IssueEventType.status_changed,
      payload: { from: existing.status, to: patch.status },
    });
  }
  if (patch.isHidden !== undefined && patch.isHidden !== existing.isHidden) {
    updateData.isHidden = patch.isHidden;
    events.push({
      type: patch.isHidden ? IssueEventType.hidden : IssueEventType.unhidden,
      payload: {},
    });
  }
  if (patch.isLocked !== undefined && patch.isLocked !== existing.isLocked) {
    updateData.isLocked = patch.isLocked;
    events.push({
      type: patch.isLocked ? IssueEventType.locked : IssueEventType.unlocked,
      payload: {},
    });
  }
  if (
    patch.isReviewed !== undefined &&
    patch.isReviewed !== existing.isReviewed
  ) {
    updateData.isReviewed = patch.isReviewed;
    updateData.reviewedAt = patch.isReviewed ? new Date() : null;
    updateData.reviewedBy = patch.isReviewed
      ? { connect: { id: actor.userId } }
      : { disconnect: true };
  }
  if (
    patch.classification !== undefined &&
    patch.classification !== existing.classification
  ) {
    updateData.classification = patch.classification;
    if (
      patch.classification === IssueClassification.helpdesk_ticket &&
      !existing.isHidden &&
      patch.isHidden === undefined
    ) {
      updateData.isHidden = true;
      events.push({
        type: IssueEventType.hidden,
        payload: { reason: "classified_as_helpdesk" },
      });
    }
  }

  const mutate = async (tx: Prisma.TransactionClient) => {
    await lockFeedbackIssue(
      tx,
      actor,
      issueId,
      expectedUpdatedAt ?? existing.updatedAt.toISOString(),
    );
    if (
      patch.assignedToMemberId &&
      !(await tx.teamMember.findFirst({
        where: {
          id: patch.assignedToMemberId,
          tenantId: actor.tenantId,
          isActive: true,
        },
        select: { id: true },
      }))
    )
      throw new FeedbackOperationError("Team member not found or inactive");
    const updated = await tx.issue.update({
      where: { id: existing.id },
      data: updateData,
      select: { id: true, title: true, status: true, updatedAt: true },
    });
    if (events.length) {
      await tx.issueEvent.createMany({
        data: events.map((event) => ({
          issueId: existing.id,
          tenantId: actor.tenantId,
          actorUserId: actor.userId,
          type: event.type,
          payload: event.payload,
        })),
      });
    }
    return updated;
  };
  const issue = txOverride
    ? await mutate(txOverride)
    : await db.$transaction(mutate);

  const notificationEffects: NotificationEffect[] = [];
  const statusEvent = events.find(
    (event) => event.type === IssueEventType.status_changed,
  );
  if (statusEvent) {
    const payload = statusEvent.payload as { from: string; to: string };
    notificationEffects.push(() =>
      notifyStatusChange({
        issueId,
        tenantId: actor.tenantId,
        actorUserId: actor.userId,
        oldStatus: payload.from,
        newStatus: payload.to,
      }),
    );
    if (payload.to === "shipped")
      notificationEffects.push(() =>
        generateAndSaveChangelogEntry(issueId, actor.tenantId).then(
          () => undefined,
        ),
      );
  }
  return { issue, notificationEffects };
}

export async function addFeedbackMessage(
  actor: FeedbackOperationActor,
  issueId: string,
  input: {
    kind: "public_comment" | "helpdesk_reply" | "internal_note";
    body: string;
    sendEmail?: boolean;
  },
  expectedUpdatedAt?: string | FeedbackIssueVersion,
  txOverride?: Prisma.TransactionClient,
) {
  const client = txOverride ?? db;
  const issue = await client.issue.findFirst({
    where: { id: issueId, tenantId: actor.tenantId },
    select: {
      id: true,
      title: true,
      classification: true,
      createdByUserId: true,
      isHidden: true,
      isLocked: true,
      updatedAt: true,
    },
  });
  if (!issue) throw new FeedbackOperationError("Issue not found");
  const isStaff = isStaffActor(actor);
  if (input.kind !== "public_comment" && !isStaff)
    throw new FeedbackOperationError("Staff access is required");
  if (
    (issue.isHidden ||
      issue.classification === IssueClassification.helpdesk_ticket) &&
    !isStaff &&
    issue.createdByUserId !== actor.userId
  )
    throw new FeedbackOperationError("Issue not found");
  if (issue.isLocked && !isStaff)
    throw new FeedbackOperationError("Issue is locked");
  if (
    input.kind === "helpdesk_reply" &&
    issue.classification !== IssueClassification.helpdesk_ticket
  )
    throw new FeedbackOperationError("Issue is not a helpdesk ticket");
  if (input.kind === "internal_note") {
    const mutateNote = async (tx: Prisma.TransactionClient) => {
      await lockFeedbackIssue(
        tx,
        actor,
        issueId,
        expectedUpdatedAt ?? issue.updatedAt.toISOString(),
      );
      const created = await tx.internalNote.create({
        data: {
          issueId,
          tenantId: actor.tenantId,
          userId: actor.userId,
          body: input.body,
        },
        select: { id: true, body: true, createdAt: true },
      });
      await tx.issue.update({
        where: { id: issueId },
        data: { updatedAt: new Date() },
      });
      return created;
    };
    const note = txOverride
      ? await mutateNote(txOverride)
      : await db.$transaction(mutateNote);
    return { result: note, notificationEffects: [] as NotificationEffect[] };
  }
  const isHelpdeskReply = input.kind === "helpdesk_reply";
  const mutateComment = async (tx: Prisma.TransactionClient) => {
    await lockFeedbackIssue(
      tx,
      actor,
      issueId,
      expectedUpdatedAt ?? issue.updatedAt.toISOString(),
    );
    const created = await tx.comment.create({
      data: {
        issueId,
        tenantId: actor.tenantId,
        userId: actor.userId,
        body: input.body,
        isStaff,
        isHelpdeskReply,
      },
      select: { id: true, body: true, createdAt: true },
    });
    await tx.issueEvent.create({
      data: {
        issueId,
        tenantId: actor.tenantId,
        actorUserId: actor.userId,
        type: IssueEventType.comment_added,
        payload: { commentId: created.id, isStaff, isHelpdeskReply },
      },
    });
    await tx.issue.update({
      where: { id: issueId },
      data: { updatedAt: new Date() },
    });
    return created;
  };
  const comment = txOverride
    ? await mutateComment(txOverride)
    : await db.$transaction(mutateComment);
  const notificationEffects: NotificationEffect[] = [
    isHelpdeskReply
      ? async () => {
          await notifyHelpdeskReply({
            issueId,
            tenantId: actor.tenantId,
            commentId: comment.id,
            staffUserId: actor.userId,
            staffName: actor.name || actor.email,
            replyBody: input.body,
            creatorUserId: issue.createdByUserId,
            sendEmail: Boolean(input.sendEmail),
          });
          if (input.sendEmail && !isEmailConfigured())
            throw new FeedbackOperationError(
              "Helpdesk email provider is not configured",
            );
        }
      : () =>
          notifyNewComment({
            issueId,
            tenantId: actor.tenantId,
            commentId: comment.id,
            commenterId: actor.userId,
            commenterName: actor.name || actor.email,
            commentBody: input.body,
            isStaffReply: isStaff,
          }),
  ];
  return { result: comment, notificationEffects };
}

export async function addFeedbackMessageAndPatch(
  actor: FeedbackOperationActor,
  issueId: string,
  input: {
    kind: "public_comment" | "helpdesk_reply" | "internal_note";
    body: string;
    sendEmail?: boolean;
    patch?: FeedbackIssuePatch;
  },
  expectedUpdatedAt?: string | FeedbackIssueVersion,
) {
  return db.$transaction(async (tx) => {
    const message = await addFeedbackMessage(
      actor,
      issueId,
      input,
      expectedUpdatedAt,
      tx,
    );
    const update = input.patch
      ? await updateFeedbackIssue(actor, issueId, input.patch, undefined, tx)
      : null;
    return {
      result: { message: message.result, issue: update?.issue ?? null },
      notificationEffects: [
        ...message.notificationEffects,
        ...(update?.notificationEffects ?? []),
      ],
    };
  });
}

export async function mergeFeedbackIssues(
  actor: FeedbackOperationActor,
  canonicalIssueId: string,
  duplicateIssueId: string,
  expectedVersions?: Record<string, string | FeedbackIssueVersion>,
) {
  if (!isStaffActor(actor))
    throw new FeedbackOperationError("Staff access is required");
  if (canonicalIssueId === duplicateIssueId)
    throw new FeedbackOperationError("Cannot merge an issue into itself");
  const [canonical, duplicate] = await Promise.all([
    db.issue.findFirst({
      where: { id: canonicalIssueId, tenantId: actor.tenantId },
      select: { id: true, title: true, canonicalIssueId: true },
    }),
    db.issue.findFirst({
      where: { id: duplicateIssueId, tenantId: actor.tenantId },
      select: { id: true, title: true, canonicalIssueId: true },
    }),
  ]);
  if (!canonical || !duplicate)
    throw new FeedbackOperationError("Canonical or duplicate issue not found");
  if (canonical.canonicalIssueId)
    throw new FeedbackOperationError("Canonical issue has already been merged");
  if (duplicate.canonicalIssueId)
    throw new FeedbackOperationError("Duplicate issue has already been merged");

  const transfer = await db.$transaction(async (tx) => {
    for (const id of [canonicalIssueId, duplicateIssueId].sort()) {
      const current = await lockFeedbackIssue(
        tx,
        actor,
        id,
        expectedVersions?.[id],
      );
      if (current.canonicalIssueId)
        throw new StaleFeedbackResourceError("Issue has already been merged");
    }
    const [
      duplicateVotes,
      canonicalVotes,
      duplicateWatchers,
      canonicalWatchers,
    ] = await Promise.all([
      tx.issueVote.findMany({
        where: {
          issueId: duplicateIssueId,
          issue: { tenantId: actor.tenantId },
          user: { tenantId: actor.tenantId },
        },
        select: { userId: true },
      }),
      tx.issueVote.findMany({
        where: {
          issueId: canonicalIssueId,
          issue: { tenantId: actor.tenantId },
          user: { tenantId: actor.tenantId },
        },
        select: { userId: true },
      }),
      tx.watcher.findMany({
        where: {
          issueId: duplicateIssueId,
          issue: { tenantId: actor.tenantId },
          user: { tenantId: actor.tenantId },
        },
        select: {
          userId: true,
          inAppEnabled: true,
          emailEnabled: true,
        },
      }),
      tx.watcher.findMany({
        where: {
          issueId: canonicalIssueId,
          issue: { tenantId: actor.tenantId },
          user: { tenantId: actor.tenantId },
        },
        select: { userId: true },
      }),
    ]);
    const voteUsers = new Set(canonicalVotes.map((vote) => vote.userId));
    const watcherUsers = new Set(
      canonicalWatchers.map((watcher) => watcher.userId),
    );
    const votes = duplicateVotes.filter((vote) => !voteUsers.has(vote.userId));
    const watchers = duplicateWatchers.filter(
      (watcher) => !watcherUsers.has(watcher.userId),
    );
    if (votes.length)
      await tx.issueVote.createMany({
        data: votes.map((vote) => ({
          issueId: canonicalIssueId,
          userId: vote.userId,
        })),
        skipDuplicates: true,
      });
    if (watchers.length)
      await tx.watcher.createMany({
        data: watchers.map((watcher) => ({
          ...watcher,
          issueId: canonicalIssueId,
        })),
        skipDuplicates: true,
      });
    await tx.issue.update({
      where: { id: duplicateIssueId },
      data: { canonicalIssueId, isLocked: true },
    });
    await tx.issue.update({
      where: { id: canonicalIssueId },
      data: { updatedAt: new Date() },
    });
    await tx.issueEvent.createMany({
      data: [
        {
          issueId: canonicalIssueId,
          tenantId: actor.tenantId,
          actorUserId: actor.userId,
          type: IssueEventType.duplicate_merged,
          payload: {
            duplicateIssueId,
            duplicateTitle: duplicate.title,
            votesTransferred: votes.length,
            watchersTransferred: watchers.length,
          },
        },
        {
          issueId: duplicateIssueId,
          tenantId: actor.tenantId,
          actorUserId: actor.userId,
          type: IssueEventType.marked_as_duplicate,
          payload: { canonicalIssueId, canonicalTitle: canonical.title },
        },
      ],
    });
    return {
      votesTransferred: votes.length,
      watchersTransferred: watchers.length,
    };
  });
  return {
    result: { canonicalIssueId, duplicateIssueId, ...transfer },
    notificationEffects: [
      () =>
        notifyIssueMerged({
          duplicateIssueId,
          canonicalIssueId,
          tenantId: actor.tenantId,
          actorUserId: actor.userId,
        }),
    ] as NotificationEffect[],
  };
}

export async function runFeedbackNotificationEffects(
  effects: NotificationEffect[],
) {
  const warnings: string[] = [];
  for (const effect of effects) {
    try {
      await effect();
    } catch {
      warnings.push(
        "A notification or changelog side effect failed; the feedback mutation was applied. Do not replay it to resend.",
      );
    }
  }
  return warnings;
}
