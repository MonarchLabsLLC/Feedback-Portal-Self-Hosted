import "server-only";
import OpenAI from "openai";
import { resolveAiConfiguration } from "@/lib/ai/settings";
import {
  FeedbackAgentExecutionItemStatus,
  FeedbackAgentExecutionStatus,
  type FeedbackAgentActionExecution,
  FeedbackAgentProposalStatus,
  IssueClassification,
  IssueStatus,
  IssueType,
  Prisma,
} from "@/generated/prisma/client";
import {
  addFeedbackMessageAndPatch,
  createFeedbackIssue,
  mergeFeedbackIssues,
  runFeedbackNotificationEffects,
  updateFeedbackIssue,
  StaleFeedbackResourceError,
  FeedbackOperationError,
  type FeedbackIssuePatch,
  type FeedbackOperationActor,
} from "@/lib/feedback-operations";
import { db } from "@/lib/db";
import {
  feedbackIssueVersionSelect,
  toFeedbackIssueVersion,
  type FeedbackIssueVersion,
} from "@/lib/feedback-resource-version";
import {
  assertCanEditIssueContent,
  assertFeedbackAgentExecutionAccess,
  assertFeedbackAgentWriteAccess,
  resolveFeedbackAgentActor,
  type FeedbackAgentActor,
} from "./access";
import { canonicalJson, sha256 } from "./bridge-signing";
import {
  FEEDBACK_AGENT_MAX_SELECTION,
  FEEDBACK_AGENT_PROPOSAL_TTL_MS,
  FEEDBACK_AGENT_QUERY_SELECTION_TTL_MS,
} from "./constants";
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from "./errors";
import {
  resourceSnapshotIsFresh,
  selectionBindingError,
  selectionCanBeActionable,
} from "./policy";
import { validateAgentSidecarSession } from "./session-tickets";
import {
  executeFeedbackOperationInputSchema,
  getFeedbackIssueInputSchema,
  listFeedbackResourcesInputSchema,
  prepareFeedbackOperationInputSchema,
  queryFeedbackInputSchema,
  type AgentActionRequest,
  type PrepareFeedbackOperationInput,
  type QueryFeedbackInput,
} from "./schemas";

type IssueSnapshot = FeedbackIssueVersion;

export async function dispatchAgentAction(request: AgentActionRequest) {
  await validateAgentSidecarSession({
    sessionId: request.context.sidecarSessionId,
    ...request.actor,
  });
  const actor = await resolveFeedbackAgentActor({
    email: request.actor.email,
    tenantId: request.actor.tenantId,
  });
  switch (request.action) {
    case "query-feedback":
      return queryFeedback(
        actor,
        request,
        queryFeedbackInputSchema.parse(request.input),
      );
    case "get-feedback-issue":
      return getFeedbackIssue(
        actor,
        getFeedbackIssueInputSchema.parse(request.input),
      );
    case "list-feedback-resources":
      return listFeedbackResources(
        actor,
        listFeedbackResourcesInputSchema.parse(request.input),
      );
    case "prepare-feedback-operation":
      return prepareFeedbackOperation(
        actor,
        request,
        prepareFeedbackOperationInputSchema.parse(request.input),
      );
    case "execute-feedback-operation":
      return executeFeedbackOperation(
        actor,
        request,
        executeFeedbackOperationInputSchema.parse(request.input),
      );
  }
}

async function queryFeedback(
  actor: FeedbackAgentActor,
  request: AgentActionRequest,
  input: QueryFeedbackInput,
) {
  // Provider discovery is outside the SQL transaction. Exact counts, rows and
  // saved versions share one MVCC snapshot, including concurrent staff edits.
  const semantic =
    input.text && input.searchMode !== "keyword"
      ? await semanticCandidates(
          actor.tenantId,
          input.text,
          Math.min(input.limit, 50),
        )
      : {
          available: false,
          reason: "Semantic discovery was not requested",
          candidates: [] as Array<{ issueId: string; similarity: number }>,
        };
  return db.$transaction(
    async (tx) => {
      const where = buildIssueWhere(actor.tenantId, input);
      const exactRows =
        input.searchMode === "semantic"
          ? []
          : await tx.issue.findMany({
              where,
              select: {
                id: true,
                title: true,
                type: true,
                status: true,
                classification: true,
                isHidden: true,
                isLocked: true,
                isReviewed: true,
                canonicalIssueId: true,
                assignedToMemberId: true,
                createdAt: true,
                updatedAt: true,
                app: { select: { id: true, slug: true, displayName: true } },
                assignedTo: {
                  where: { tenantId: actor.tenantId },
                  select: { id: true, name: true },
                },
                tags: { select: { tag: true } },
                _count: scopedIssueCounts(actor.tenantId),
              },
            });
      const voteFiltered =
        input.minimumVotes === undefined
          ? exactRows
          : exactRows.filter((row) => row._count.votes >= input.minimumVotes!);
      const sorted = sortIssueRows(voteFiltered, input.sort);
      const exactCount = sorted.length;
      const boundedRows = sorted.slice(0, input.limit);
      const semanticIds = semantic.candidates
        .map((candidate) => candidate.issueId)
        .filter((id) => !boundedRows.some((row) => row.id === id));
      const relatedRows = semanticIds.length
        ? await tx.issue.findMany({
            where: {
              AND: [
                buildIssueWhere(actor.tenantId, {
                  ...input,
                  searchMode: "semantic",
                }),
                { id: { in: semanticIds } },
              ],
            },
            select: {
              id: true,
              title: true,
              type: true,
              status: true,
              app: { select: { id: true, slug: true, displayName: true } },
              updatedAt: true,
              _count: {
                select: {
                  votes: { where: { user: { tenantId: actor.tenantId } } },
                },
              },
            },
          })
        : [];
      const actionable = selectionCanBeActionable(exactCount, input.searchMode);
      const snapshots = actionable
        ? (
            await tx.issue.findMany({
              where: {
                tenantId: actor.tenantId,
                id: { in: sorted.map((row) => row.id) },
              },
              select: snapshotSelect,
            })
          ).map(toSnapshot)
        : [];
      const selection = actionable
        ? await tx.feedbackAgentQuerySelection.create({
            data: {
              tenantId: actor.tenantId,
              createdById: actor.userId,
              threadId: request.context.threadId,
              query: input as unknown as Prisma.InputJsonValue,
              snapshots: snapshots as unknown as Prisma.InputJsonValue,
              matchedCount: exactCount,
              actionable: true,
              expiresAt: new Date(
                Date.now() + FEEDBACK_AGENT_QUERY_SELECTION_TTL_MS,
              ),
            },
            select: { id: true, expiresAt: true },
          })
        : null;
      return {
        methodology: input.searchMode,
        exactMatchedCount: exactCount,
        returnedCount: boundedRows.length,
        truncated: exactCount > boundedRows.length,
        selection: selection
          ? {
              id: selection.id,
              expiresAt: selection.expiresAt.toISOString(),
              includesAllExactMatches: true,
            }
          : null,
        selectionUnavailableReason: actionable
          ? null
          : exactCount > FEEDBACK_AGENT_MAX_SELECTION
            ? `The exact cohort contains ${exactCount} issues; narrow it to ${FEEDBACK_AGENT_MAX_SELECTION} or fewer before preparing bulk work.`
            : input.searchMode === "semantic"
              ? "Semantic candidates are related results, not an exhaustive exact cohort."
              : "No matching issues were found.",
        breakdowns: buildBreakdowns(sorted),
        coverage: {
          keyword:
            input.searchMode === "semantic"
              ? "not run"
              : "Exact case-insensitive search across titles, descriptions, comments, and internal notes, after tenant and field filters.",
          semantic: semantic.available
            ? `Returned ${semantic.candidates.length} related embedding candidates. These are discovery results and are not included in the exact count.`
            : semantic.reason,
        },
        issues: boundedRows.map((row) => ({
          id: row.id,
          title: row.title,
          app: row.app,
          type: row.type,
          status: row.status,
          classification: row.classification,
          assignedTo: row.assignedTo,
          votes: row._count.votes,
          comments: row._count.comments,
          tags: row.tags.map((item) => item.tag),
          isReviewed: row.isReviewed,
          isHidden: row.isHidden,
          isLocked: row.isLocked,
          updatedAt: row.updatedAt.toISOString(),
          url: `/issues/${row.id}`,
        })),
        relatedCandidates: relatedRows
          .filter(
            (row) =>
              input.minimumVotes === undefined ||
              row._count.votes >= input.minimumVotes,
          )
          .map((row) => ({
            id: row.id,
            title: row.title,
            app: row.app,
            type: row.type,
            status: row.status,
            updatedAt: row.updatedAt.toISOString(),
            similarity:
              semantic.candidates.find(
                (candidate) => candidate.issueId === row.id,
              )?.similarity ?? null,
            url: `/issues/${row.id}`,
          })),
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      timeout: 15_000,
    },
  );
}

function buildIssueWhere(
  tenantId: string,
  input: QueryFeedbackInput,
): Prisma.IssueWhereInput {
  const and: Prisma.IssueWhereInput[] = [{ tenantId }];
  if (input.text && input.searchMode !== "semantic") {
    and.push({
      OR: [
        { title: { contains: input.text, mode: "insensitive" } },
        { body: { contains: input.text, mode: "insensitive" } },
        {
          comments: {
            some: {
              tenantId,
              user: { tenantId },
              body: { contains: input.text, mode: "insensitive" },
            },
          },
        },
        {
          internalNotes: {
            some: {
              tenantId,
              user: { tenantId },
              body: { contains: input.text, mode: "insensitive" },
            },
          },
        },
      ],
    });
  }
  if (input.appIds?.length) and.push({ appId: { in: input.appIds } });
  if (input.types?.length)
    and.push({ type: { in: input.types as IssueType[] } });
  if (input.statuses?.length)
    and.push({ status: { in: input.statuses as IssueStatus[] } });
  if (input.classifications?.length)
    and.push({
      classification: { in: input.classifications as IssueClassification[] },
    });
  if (input.assignedToMemberIds?.length || input.unassigned) {
    const assignment: Prisma.IssueWhereInput[] = [];
    if (input.assignedToMemberIds?.length)
      assignment.push({
        assignedToMemberId: { in: input.assignedToMemberIds },
      });
    if (input.unassigned) assignment.push({ assignedToMemberId: null });
    and.push({ OR: assignment });
  }
  if (input.createdFrom || input.createdTo)
    and.push({
      createdAt: {
        ...(input.createdFrom ? { gte: new Date(input.createdFrom) } : {}),
        ...(input.createdTo ? { lte: new Date(input.createdTo) } : {}),
      },
    });
  if (input.updatedFrom || input.updatedTo)
    and.push({
      updatedAt: {
        ...(input.updatedFrom ? { gte: new Date(input.updatedFrom) } : {}),
        ...(input.updatedTo ? { lte: new Date(input.updatedTo) } : {}),
      },
    });
  if (input.isReviewed !== undefined)
    and.push({ isReviewed: input.isReviewed });
  if (input.isHidden !== undefined) and.push({ isHidden: input.isHidden });
  if (input.isLocked !== undefined) and.push({ isLocked: input.isLocked });
  for (const tag of input.tags ?? [])
    and.push({ tags: { some: { tag: { equals: tag, mode: "insensitive" } } } });
  return { AND: and };
}

async function semanticCandidates(
  tenantId: string,
  text: string,
  limit: number,
) {
  const config = await resolveAiConfiguration(tenantId);
  if (!config.openaiKey)
    return {
      available: false,
      reason:
        "Semantic discovery is unavailable because no embedding provider is configured.",
      candidates: [] as Array<{ issueId: string; similarity: number }>,
    };
  try {
    const client = new OpenAI({ apiKey: config.openaiKey });
    const response = await client.embeddings.create({
      model:
        process.env.FEEDBACK_AGENT_EMBEDDING_MODEL || "text-embedding-3-small",
      input: text,
    });
    const vector = `[${response.data[0].embedding.join(",")}]`;
    const rows = await db.$queryRaw<
      Array<{ issueId: string; similarity: number }>
    >(Prisma.sql`
      SELECT ie.issue_id AS "issueId", 1 - (ie.embedding <=> ${vector}::vector) AS similarity
      FROM issue_embeddings ie
      INNER JOIN issues i ON i.id = ie.issue_id
      WHERE i.tenant_id = ${tenantId}
      ORDER BY ie.embedding <=> ${vector}::vector
      LIMIT ${limit}
    `);
    return {
      available: true,
      reason: null,
      candidates: rows.map((row) => ({
        issueId: row.issueId,
        similarity: Number(row.similarity),
      })),
    };
  } catch {
    return {
      available: false,
      reason:
        "Semantic discovery could not run; exact keyword/filter results are still complete.",
      candidates: [] as Array<{ issueId: string; similarity: number }>,
    };
  }
}

async function getFeedbackIssue(
  actor: FeedbackAgentActor,
  input: { issueId: string },
) {
  const issue = await db.issue.findFirst({
    where: {
      id: input.issueId,
      tenantId: actor.tenantId,
      createdBy: { tenantId: actor.tenantId },
    },
    include: {
      app: {
        select: { id: true, slug: true, displayName: true, isActive: true },
      },
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: {
        where: { tenantId: actor.tenantId },
        select: { id: true, name: true, isActive: true },
      },
      canonicalIssue: {
        where: { tenantId: actor.tenantId },
        select: { id: true, title: true },
      },
      duplicates: {
        where: { tenantId: actor.tenantId },
        select: { id: true, title: true, updatedAt: true },
      },
      comments: {
        where: { tenantId: actor.tenantId, user: { tenantId: actor.tenantId } },
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          _count: {
            select: {
              votes: { where: { user: { tenantId: actor.tenantId } } },
            },
          },
          attachments: {
            where: { tenantId: actor.tenantId },
            select: {
              id: true,
              fileName: true,
              mimeType: true,
              sizeBytes: true,
            },
          },
        },
      },
      internalNotes: {
        where: { tenantId: actor.tenantId, user: { tenantId: actor.tenantId } },
        orderBy: { createdAt: "asc" },
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      events: {
        where: {
          tenantId: actor.tenantId,
          actor: { tenantId: actor.tenantId },
        },
        orderBy: { createdAt: "asc" },
        include: { actor: { select: { id: true, name: true, email: true } } },
      },
      watchers: {
        where: { user: { tenantId: actor.tenantId } },
        select: {
          userId: true,
          emailEnabled: true,
          inAppEnabled: true,
          user: { select: { name: true } },
        },
      },
      attachments: {
        where: { tenantId: actor.tenantId },
        select: {
          id: true,
          fileName: true,
          mimeType: true,
          sizeBytes: true,
          widthPx: true,
          heightPx: true,
          createdAt: true,
        },
      },
      tags: { select: { tag: true } },
      _count: scopedIssueCounts(actor.tenantId),
    },
  });
  if (!issue) throw notFoundError("Issue not found");
  return {
    ...issue,
    tags: issue.tags.map((tag) => tag.tag),
    url: `/issues/${issue.id}`,
  };
}

function scopedIssueCounts(tenantId: string) {
  return {
    select: {
      votes: { where: { user: { tenantId } } },
      watchers: { where: { user: { tenantId } } },
      comments: { where: { tenantId, user: { tenantId } } },
    },
  };
}

async function listFeedbackResources(
  actor: FeedbackAgentActor,
  input: { includeInactiveApps: boolean },
) {
  const [apps, teamMembers] = await Promise.all([
    db.app.findMany({
      where: input.includeInactiveApps ? {} : { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { displayName: "asc" }],
      select: { id: true, slug: true, displayName: true, isActive: true },
    }),
    db.teamMember.findMany({
      where: { tenantId: actor.tenantId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  return {
    apps,
    teamMembers,
    issueTypes: Object.values(IssueType),
    statuses: Object.values(IssueStatus),
    classifications: Object.values(IssueClassification),
    operations: {
      createIssue: true,
      updateWorkflow: true,
      assignment: true,
      publicStaffComment: true,
      helpdeskReply: true,
      internalNote: true,
      mergeDuplicate: true,
      bulkLimit: FEEDBACK_AGENT_MAX_SELECTION,
      titleAndBodyEditing: ["admin", "superadmin"],
      requiresApprovalForEveryWrite: true,
      prohibited: [
        "delete issues or comments",
        "change votes",
        "manage users/apps/team",
        "code execution",
        "code or deployment",
      ],
    },
  };
}

async function prepareFeedbackOperation(
  actor: FeedbackAgentActor,
  request: AgentActionRequest,
  input: PrepareFeedbackOperationInput,
) {
  assertFeedbackAgentWriteAccess(actor);
  if (
    input.operation === "update_issue" &&
    (input.patch.title !== undefined || input.patch.body !== undefined)
  )
    assertCanEditIssueContent(actor);
  const existing = await db.feedbackAgentActionProposal.findUnique({
    where: { idempotencyKey: request.idempotencyKey },
  });
  if (existing) {
    if (
      existing.tenantId !== actor.tenantId ||
      existing.createdById !== actor.userId ||
      existing.threadId !== request.context.threadId ||
      existing.requestHash !== sha256(canonicalJson(input))
    )
      throw conflictError(
        "Idempotency key was already used for another proposal",
      );
    return proposalResponse(existing);
  }
  const prepared = await preparePayload(actor, request.context.threadId, input);
  const requestHash = sha256(canonicalJson(input));
  const hashMaterial = {
    tenantId: actor.tenantId,
    userId: actor.userId,
    threadId: request.context.threadId,
    operation: input,
    snapshots: prepared.snapshots,
    preview: prepared.preview,
  };
  const proposalHash = sha256(canonicalJson(hashMaterial));
  const proposal = await db.feedbackAgentActionProposal.create({
    data: {
      tenantId: actor.tenantId,
      createdById: actor.userId,
      action: input.operation,
      status: FeedbackAgentProposalStatus.pending,
      payload: input as unknown as Prisma.InputJsonValue,
      preview: prepared.preview as Prisma.InputJsonValue,
      resourceVersionSnapshot:
        prepared.snapshots as unknown as Prisma.InputJsonValue,
      requestHash,
      proposalHash,
      idempotencyKey: request.idempotencyKey,
      threadId: request.context.threadId,
      runId: request.context.runId,
      turnId: request.context.turnId,
      expiresAt: new Date(Date.now() + FEEDBACK_AGENT_PROPOSAL_TTL_MS),
    },
  });
  return proposalResponse(proposal);
}

async function preparePayload(
  actor: FeedbackAgentActor,
  threadId: string,
  input: PrepareFeedbackOperationInput,
) {
  let snapshots: IssueSnapshot[] = [];
  if (input.operation === "bulk_update" || input.operation === "bulk_reply") {
    const selection = await db.feedbackAgentQuerySelection.findFirst({
      where: { id: input.selectionId, tenantId: actor.tenantId },
    });
    if (!selection)
      throw notFoundError(
        "Saved selection is missing, expired, or belongs to another actor or conversation",
      );
    const bindingError = selectionBindingError(selection, actor, threadId);
    if (bindingError) throw validationError(bindingError);
    snapshots = parseSnapshots(selection.snapshots);
    if (
      selection.matchedCount !== snapshots.length ||
      snapshots.length > FEEDBACK_AGENT_MAX_SELECTION
    )
      throw validationError(
        `Bulk operations require an exact saved selection of ${FEEDBACK_AGENT_MAX_SELECTION} issues or fewer`,
      );
  } else if (input.operation === "create_issue") {
    const app = await db.app.findFirst({
      where: { id: input.appId, isActive: true },
      select: { id: true, updatedAt: true },
    });
    if (!app) throw notFoundError("Application not found or inactive");
  } else {
    const ids =
      input.operation === "merge_duplicate"
        ? [input.canonicalIssueId, input.duplicateIssueId]
        : [input.issueId];
    const issues = await db.issue.findMany({
      where: { id: { in: ids }, tenantId: actor.tenantId },
      select: snapshotSelect,
    });
    if (issues.length !== new Set(ids).size)
      throw notFoundError("One or more issues were not found in this tenant");
    snapshots = issues.map(toSnapshot);
    if (input.operation === "merge_duplicate")
      validateMergeSnapshots(
        snapshots,
        input.canonicalIssueId,
        input.duplicateIssueId,
      );
    if (
      input.operation === "add_reply" &&
      input.kind === "helpdesk_reply" &&
      snapshots[0].classification !== IssueClassification.helpdesk_ticket
    )
      throw validationError(
        "Helpdesk replies can only be sent to helpdesk tickets",
      );
  }
  if ("patch" in input && input.patch?.assignedToMemberId) {
    const member = await db.teamMember.findFirst({
      where: {
        id: input.patch.assignedToMemberId,
        tenantId: actor.tenantId,
        isActive: true,
      },
      select: { id: true },
    });
    if (!member) throw notFoundError("Assignee was not found or is inactive");
  }
  if (
    input.operation === "bulk_reply" &&
    input.kind === "helpdesk_reply" &&
    snapshots.some(
      (snapshot) =>
        snapshot.classification !== IssueClassification.helpdesk_ticket,
    )
  )
    throw validationError(
      "Every target must be a helpdesk ticket before preparing helpdesk replies",
    );
  const preview = await buildOperationPreview(
    actor.tenantId,
    input,
    snapshots,
    actor.userId,
  );
  return { snapshots, preview };
}

async function buildOperationPreview(
  tenantId: string,
  input: PrepareFeedbackOperationInput,
  snapshots: IssueSnapshot[],
  actorUserId: string,
) {
  const dependencies: {
    app?: { id: string; updatedAt: string };
    assignee?: { id: string; updatedAt: string };
  } = {};
  if (input.operation === "create_issue") {
    const app = await db.app.findFirst({
      where: { id: input.appId, isActive: true },
      select: { id: true, updatedAt: true },
    });
    if (!app) throw notFoundError("Application not found or inactive");
    dependencies.app = { id: app.id, updatedAt: app.updatedAt.toISOString() };
  }
  if ("patch" in input && input.patch?.assignedToMemberId) {
    const member = await db.teamMember.findFirst({
      where: { tenantId, id: input.patch.assignedToMemberId, isActive: true },
      select: { id: true, updatedAt: true },
    });
    if (!member) throw notFoundError("Assignee not found or inactive");
    dependencies.assignee = {
      id: member.id,
      updatedAt: member.updatedAt.toISOString(),
    };
  }
  const ids = snapshots.map((snapshot) => snapshot.id);
  const issues = ids.length
    ? await db.issue.findMany({
        where: { tenantId, id: { in: ids } },
        select: {
          id: true,
          title: true,
          status: true,
          classification: true,
          createdByUserId: true,
          app: { select: { displayName: true } },
          watchers: {
            where: { user: { tenantId } },
            select: {
              userId: true,
              emailEnabled: true,
              inAppEnabled: true,
            },
          },
          votes: { where: { user: { tenantId } }, select: { userId: true } },
        },
      })
    : [];
  const canonical =
    input.operation === "merge_duplicate"
      ? issues.find((issue) => issue.id === input.canonicalIssueId)
      : undefined;
  const duplicate =
    input.operation === "merge_duplicate"
      ? issues.find((issue) => issue.id === input.duplicateIssueId)
      : undefined;
  const reply =
    input.operation === "add_reply" || input.operation === "bulk_reply";
  const publicReply = reply && input.kind !== "internal_note";
  const status = "patch" in input ? input.patch?.status : undefined;
  const perTarget = issues.map((issue) => ({
    issueId: issue.id,
    statusChange:
      status && status !== issue.status
        ? { from: issue.status, to: status }
        : null,
    notificationCandidates:
      publicReply ||
      (status && status !== issue.status) ||
      input.operation === "merge_duplicate"
        ? [
            ...new Set([
              ...issue.watchers.map((watcher) => watcher.userId),
              issue.createdByUserId,
            ]),
          ].filter((id) => id !== actorUserId)
        : [],
    watcherChannels: issue.watchers.filter(
      (watcher) => watcher.userId !== actorUserId,
    ),
    helpdeskEmailRecipient:
      reply && input.kind === "helpdesk_reply" && input.sendEmail
        ? issue.createdByUserId
        : null,
    changelog: status === "shipped" && issue.status !== "shipped",
  }));
  const operationText =
    input.operation === "create_issue"
      ? `Create “${input.title}”`
      : input.operation === "update_issue"
        ? `Update “${issues[0]?.title ?? input.issueId}”`
        : input.operation === "add_reply"
          ? `Add a ${input.kind.replaceAll("_", " ")} to “${issues[0]?.title ?? input.issueId}”`
          : input.operation === "merge_duplicate"
            ? `Merge “${issues.find((issue) => issue.id === input.duplicateIssueId)?.title ?? input.duplicateIssueId}” into “${issues.find((issue) => issue.id === input.canonicalIssueId)?.title ?? input.canonicalIssueId}”`
            : `${input.operation === "bulk_reply" ? "Reply to" : "Update"} ${snapshots.length} issues from the exact saved selection`;
  return {
    summary: operationText,
    targetCount:
      input.operation === "create_issue" ||
      input.operation === "merge_duplicate"
        ? 1
        : snapshots.length,
    dependencies,
    exactIssueIds: ids,
    proposedChanges: input,
    tickets: issues.map((issue) => ({
      id: issue.id,
      title: issue.title,
      app: issue.app.displayName,
      status: issue.status,
      url: `/issues/${issue.id}`,
    })),
    anticipatedEffects: {
      notifications:
        publicReply ||
        status !== undefined ||
        input.operation === "merge_duplicate",
      helpdeskEmail:
        (input.operation === "add_reply" || input.operation === "bulk_reply") &&
        input.kind === "helpdesk_reply" &&
        input.sendEmail,
      mergeTransfers:
        canonical && duplicate
          ? {
              votes: duplicate.votes.filter(
                (vote) =>
                  !canonical.votes.some(
                    (existing) => existing.userId === vote.userId,
                  ),
              ),
              watchers: duplicate.watchers.filter(
                (watcher) =>
                  !canonical.watchers.some(
                    (existing) => existing.userId === watcher.userId,
                  ),
              ),
              duplicateLocked: true,
              canonicalIssueId: canonical.id,
              duplicateIssueId: duplicate.id,
            }
          : null,
      changelog: "patch" in input && input.patch?.status === "shipped",
      perTarget,
      deliveryPolicy:
        "Existing notification preferences and configured email providers determine delivery; delivery failures are reported as warnings.",
    },
    warning:
      "Nothing has changed yet. Approval applies this immutable proposal once; stale targets are skipped.",
  };
}

async function executeFeedbackOperation(
  actor: FeedbackAgentActor,
  request: AgentActionRequest,
  input: { proposalId: string; proposalHash: string },
) {
  assertFeedbackAgentExecutionAccess(actor);
  if (!request.context.approvedToolCallKey)
    throw forbiddenError("Durable human approval is required before execution");
  const proposal = await db.feedbackAgentActionProposal.findFirst({
    where: {
      id: input.proposalId,
      tenantId: actor.tenantId,
      createdById: actor.userId,
    },
    include: { execution: true },
  });
  if (!proposal) throw notFoundError("Proposal not found");
  if (proposal.proposalHash !== input.proposalHash)
    throw conflictError("Proposal hash does not match the immutable preview");
  if (proposal.threadId !== request.context.threadId)
    throw forbiddenError("Proposal belongs to another conversation");
  const operation = prepareFeedbackOperationInputSchema.parse(proposal.payload);
  const snapshots = parseSnapshots(proposal.resourceVersionSnapshot);
  const recomputedHash = sha256(
    canonicalJson({
      tenantId: proposal.tenantId,
      userId: proposal.createdById,
      threadId: proposal.threadId,
      operation,
      snapshots,
      preview: proposal.preview,
    }),
  );
  if (recomputedHash !== proposal.proposalHash)
    throw conflictError(
      "Stored proposal no longer matches its immutable hash; prepare it again",
    );
  if (proposal.execution)
    return (
      proposal.execution.result ?? {
        executionId: proposal.execution.id,
        status: proposal.execution.status,
        message:
          "Execution is already in progress; it will not be replayed automatically.",
      }
    );
  if (proposal.expiresAt.getTime() <= Date.now()) {
    await db.feedbackAgentActionProposal.updateMany({
      where: { id: proposal.id, status: FeedbackAgentProposalStatus.pending },
      data: { status: FeedbackAgentProposalStatus.expired },
    });
    throw conflictError("Proposal expired; prepare it again");
  }
  if (
    operation.operation === "update_issue" &&
    (operation.patch.title !== undefined || operation.patch.body !== undefined)
  )
    assertCanEditIssueContent(actor);
  const targetSnapshots =
    operation.operation === "merge_duplicate"
      ? snapshots.filter(
          (snapshot) => snapshot.id === operation.canonicalIssueId,
        )
      : snapshots;
  const approvedToolCallHash = sha256(request.context.approvedToolCallKey);
  let execution: FeedbackAgentActionExecution;
  try {
    execution = await db.$transaction(async (tx) => {
      const claimed = await tx.feedbackAgentActionProposal.updateMany({
        where: {
          id: proposal.id,
          status: FeedbackAgentProposalStatus.pending,
          expiresAt: { gt: new Date() },
        },
        data: {
          status: FeedbackAgentProposalStatus.executing,
          approvedById: actor.userId,
          approvedAt: new Date(),
          approvedToolCallHash,
          startedAt: new Date(),
        },
      });
      if (claimed.count !== 1)
        throw conflictError(
          "Proposal was already claimed or is no longer executable",
        );
      const created = await tx.feedbackAgentActionExecution.create({
        data: {
          tenantId: actor.tenantId,
          proposalId: proposal.id,
          userId: actor.userId,
          status: FeedbackAgentExecutionStatus.executing,
          requestHash: sha256(canonicalJson(input)),
          idempotencyKey: request.idempotencyKey,
          threadId: request.context.threadId,
          runId: request.context.runId,
          turnId: request.context.turnId,
        },
      });
      const targets =
        operation.operation === "create_issue"
          ? [{ targetKey: "create", issueId: null }]
          : targetSnapshots.map((snapshot) => ({
              targetKey: snapshot.id,
              issueId: snapshot.id,
            }));
      await tx.feedbackAgentActionExecutionItem.createMany({
        data: targets.map((target) => ({ executionId: created.id, ...target })),
      });
      return created;
    });
  } catch (error) {
    // A concurrent approved retry can lose the claim after waiting for the
    // winning transaction. Return its durable receipt, never a second worker.
    const previous = await db.feedbackAgentActionExecution.findFirst({
      where: {
        proposalId: proposal.id,
        tenantId: actor.tenantId,
        userId: actor.userId,
      },
    });
    if (previous)
      return (
        previous.result ?? {
          executionId: previous.id,
          status: previous.status,
          message:
            "Execution is already in progress; it will not be replayed automatically.",
        }
      );
    throw error;
  }
  const results = await mapWithConcurrency(
    targetSnapshots.length ? targetSnapshots : [null],
    4,
    (snapshot, index) =>
      executeTarget(
        actor,
        request,
        execution.id,
        operation,
        snapshot,
        snapshots,
        proposal.preview,
        index,
      ),
  );
  const succeeded = results.filter(
    (result) => result.status === "completed",
  ).length;
  const skippedStale = results.filter(
    (result) => result.status === "skipped_stale",
  ).length;
  const failed = results.filter((result) => result.status === "failed").length;
  const status =
    failed === 0 && skippedStale === 0
      ? FeedbackAgentExecutionStatus.completed
      : succeeded > 0
        ? FeedbackAgentExecutionStatus.partial
        : FeedbackAgentExecutionStatus.failed;
  const finalResult = {
    executionId: execution.id,
    status,
    succeeded,
    skippedStale,
    failed,
    targets: results,
  };
  await db.$transaction([
    db.feedbackAgentActionExecution.update({
      where: { id: execution.id },
      data: {
        status,
        result: finalResult as unknown as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    }),
    db.feedbackAgentActionProposal.update({
      where: { id: proposal.id },
      data: {
        status:
          status === FeedbackAgentExecutionStatus.failed
            ? FeedbackAgentProposalStatus.failed
            : FeedbackAgentProposalStatus.completed,
        completedAt: new Date(),
      },
    }),
  ]);
  return finalResult;
}

async function executeTarget(
  actor: FeedbackAgentActor,
  request: AgentActionRequest,
  executionId: string,
  operation: PrepareFeedbackOperationInput,
  snapshot: IssueSnapshot | null,
  allSnapshots: IssueSnapshot[],
  preview: Prisma.JsonValue,
  index: number,
) {
  const targetKey = snapshot?.id ?? "create";
  await db.feedbackAgentActionExecutionItem.update({
    where: { executionId_targetKey: { executionId, targetKey } },
    data: {
      status: FeedbackAgentExecutionItemStatus.executing,
      startedAt: new Date(),
    },
  });
  if (snapshot) {
    const current = await db.issue.findFirst({
      where: { id: snapshot.id, tenantId: actor.tenantId },
      select: snapshotSelect,
    });
    if (
      !resourceSnapshotIsFresh(snapshot, current) ||
      (current &&
        toSnapshot(current).relatedResourceHash !==
          snapshot.relatedResourceHash)
    ) {
      return finishItem(
        executionId,
        targetKey,
        FeedbackAgentExecutionItemStatus.skipped_stale,
        { issueId: snapshot.id, reason: "Issue changed after preview" },
      );
    }
  }
  try {
    await validateAgentSidecarSession({
      sessionId: request.context.sidecarSessionId,
      ...request.actor,
    });
    const freshActor = await resolveFeedbackAgentActor({
      ...request.actor,
      expectedUserId: actor.userId,
    });
    assertFeedbackAgentExecutionAccess(freshActor);
    if (
      operation.operation === "update_issue" &&
      (operation.patch.title !== undefined ||
        operation.patch.body !== undefined)
    )
      assertCanEditIssueContent(freshActor);
    const dependencies = (
      preview as {
        dependencies?: {
          app?: { id: string; updatedAt: string };
          assignee?: { id: string; updatedAt: string };
        };
      }
    ).dependencies;
    if (dependencies?.assignee) {
      const assignee = await db.teamMember.findFirst({
        where: {
          tenantId: actor.tenantId,
          id: dependencies.assignee.id,
          isActive: true,
        },
        select: { updatedAt: true },
      });
      if (
        !assignee ||
        assignee.updatedAt.toISOString() !== dependencies.assignee.updatedAt
      )
        throw new StaleFeedbackResourceError("Assignee changed after preview");
    }
    const domainActor: FeedbackOperationActor = freshActor;
    let result: unknown;
    let effects: Array<() => Promise<void>> = [];
    if (operation.operation === "create_issue")
      ({ issue: result, notificationEffects: effects } =
        await createFeedbackIssue(
          domainActor,
          operation,
          dependencies?.app?.updatedAt,
        ));
    else if (operation.operation === "update_issue")
      ({ issue: result, notificationEffects: effects } =
        await updateFeedbackIssue(
          domainActor,
          operation.issueId,
          operation.patch as FeedbackIssuePatch,
          snapshot ?? undefined,
        ));
    else if (operation.operation === "add_reply")
      ({ result, notificationEffects: effects } =
        await addFeedbackMessageAndPatch(
          domainActor,
          operation.issueId,
          operation,
          snapshot ?? undefined,
        ));
    else if (operation.operation === "merge_duplicate") {
      ({ result, notificationEffects: effects } = await mergeFeedbackIssues(
        domainActor,
        operation.canonicalIssueId,
        operation.duplicateIssueId,
        Object.fromEntries(allSnapshots.map((item) => [item.id, item])),
      ));
    } else if (operation.operation === "bulk_update")
      ({ issue: result, notificationEffects: effects } =
        await updateFeedbackIssue(
          domainActor,
          snapshot!.id,
          operation.patch as FeedbackIssuePatch,
          snapshot!,
        ));
    else
      ({ result, notificationEffects: effects } =
        await addFeedbackMessageAndPatch(
          domainActor,
          snapshot!.id,
          operation,
          snapshot!,
        ));
    const notificationWarnings = await runFeedbackNotificationEffects(effects);
    return finishItem(
      executionId,
      targetKey,
      FeedbackAgentExecutionItemStatus.completed,
      {
        issueId: snapshot?.id ?? (result as { id?: string })?.id,
        result,
        notificationWarnings,
      },
    );
  } catch (error) {
    if (error instanceof StaleFeedbackResourceError)
      return finishItem(
        executionId,
        targetKey,
        FeedbackAgentExecutionItemStatus.skipped_stale,
        { issueId: snapshot?.id, reason: error.message },
      );
    return finishItem(
      executionId,
      targetKey,
      FeedbackAgentExecutionItemStatus.failed,
      {
        issueId: snapshot?.id,
        error:
          error instanceof FeedbackOperationError
            ? error.message
            : "Operation failed or access was revoked; no automatic retry is permitted.",
        index,
      },
    );
  }
}

async function finishItem(
  executionId: string,
  targetKey: string,
  status: FeedbackAgentExecutionItemStatus,
  result: Record<string, unknown>,
) {
  // Return exactly the same JSON representation that durable retries read.
  const normalized = JSON.parse(JSON.stringify(result)) as Record<
    string,
    Prisma.InputJsonValue
  >;
  await db.feedbackAgentActionExecutionItem.update({
    where: { executionId_targetKey: { executionId, targetKey } },
    data: {
      status,
      result: normalized,
      failureMessage:
        status === FeedbackAgentExecutionItemStatus.failed
          ? String(result.error ?? "Operation failed")
          : null,
      completedAt: new Date(),
    },
  });
  return { targetKey, status, ...normalized };
}

const snapshotSelect = feedbackIssueVersionSelect;
const toSnapshot = toFeedbackIssueVersion;
function parseSnapshots(value: Prisma.JsonValue): IssueSnapshot[] {
  if (!Array.isArray(value))
    throw validationError("Proposal resource snapshot is invalid");
  return value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw validationError("Proposal resource snapshot is invalid");
    const row = item as Record<string, Prisma.JsonValue>;
    if (typeof row.id !== "string" || typeof row.updatedAt !== "string")
      throw validationError("Proposal resource snapshot is invalid");
    if (typeof row.relatedResourceHash !== "string")
      throw validationError("Proposal resource snapshot is invalid");
    return {
      id: row.id,
      updatedAt: row.updatedAt,
      status: String(row.status),
      canonicalIssueId:
        typeof row.canonicalIssueId === "string" ? row.canonicalIssueId : null,
      assignedToMemberId:
        typeof row.assignedToMemberId === "string"
          ? row.assignedToMemberId
          : null,
      classification: String(row.classification),
      relatedResourceHash: row.relatedResourceHash,
    };
  });
}
function validateMergeSnapshots(
  snapshots: IssueSnapshot[],
  canonicalId: string,
  duplicateId: string,
) {
  if (canonicalId === duplicateId)
    throw validationError("Cannot merge an issue into itself");
  if (snapshots.find((item) => item.id === canonicalId)?.canonicalIssueId)
    throw validationError("Canonical issue has already been merged");
  if (snapshots.find((item) => item.id === duplicateId)?.canonicalIssueId)
    throw validationError("Duplicate issue has already been merged");
}
function sortIssueRows<
  T extends { createdAt: Date; updatedAt: Date; _count: { votes: number } },
>(rows: T[], sort: QueryFeedbackInput["sort"]) {
  return [...rows].sort((a, b) =>
    sort === "oldest"
      ? a.createdAt.getTime() - b.createdAt.getTime()
      : sort === "updated"
        ? b.updatedAt.getTime() - a.updatedAt.getTime()
        : sort === "newest"
          ? b.createdAt.getTime() - a.createdAt.getTime()
          : b._count.votes - a._count.votes ||
            b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
}
function buildBreakdowns(
  rows: Array<{
    app: { id: string; displayName: string };
    status: string;
    type: string;
    classification: string;
  }>,
) {
  return {
    byApp: countBy(rows, (row) => `${row.app.id}|${row.app.displayName}`),
    byStatus: countBy(rows, (row) => row.status),
    byType: countBy(rows, (row) => row.type),
    byClassification: countBy(rows, (row) => row.classification),
  };
}
function countBy<T>(rows: T[], key: (row: T) => string) {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}
function proposalResponse(proposal: {
  id: string;
  proposalHash: string;
  preview: Prisma.JsonValue;
  expiresAt: Date;
  status: FeedbackAgentProposalStatus;
}) {
  return {
    proposalId: proposal.id,
    proposalHash: proposal.proposalHash,
    status: proposal.status,
    expiresAt: proposal.expiresAt.toISOString(),
    preview: proposal.preview,
    requiresApproval: true,
  };
}
async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
) {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (cursor < items.length) {
        const index = cursor++;
        results[index] = await mapper(items[index], index);
      }
    }),
  );
  return results;
}
