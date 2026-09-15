import { z } from "zod";
import { FEEDBACK_AGENT_ACTIONS } from "@/modules/agent-native/constants";

const issueTypeSchema = z.enum(["critical", "bug", "feature"]);
const issueStatusSchema = z.enum([
  "open",
  "investigating",
  "planned",
  "in_progress",
  "back_burner",
  "shipped",
  "wont_fix",
]);
const classificationSchema = z.enum(["public_ticket", "helpdesk_ticket"]);

export const queryFeedbackInputSchema = z
  .object({
    text: z.string().trim().min(2).max(500).optional(),
    searchMode: z.enum(["keyword", "semantic", "hybrid"]).default("keyword"),
    appIds: z.array(z.string().min(1)).max(50).optional(),
    types: z.array(issueTypeSchema).max(3).optional(),
    statuses: z.array(issueStatusSchema).max(7).optional(),
    classifications: z.array(classificationSchema).max(2).optional(),
    assignedToMemberIds: z.array(z.string().min(1)).max(50).optional(),
    unassigned: z.boolean().optional(),
    createdFrom: z.string().datetime({ offset: true }).optional(),
    createdTo: z.string().datetime({ offset: true }).optional(),
    updatedFrom: z.string().datetime({ offset: true }).optional(),
    updatedTo: z.string().datetime({ offset: true }).optional(),
    minimumVotes: z.number().int().min(0).max(1_000_000).optional(),
    isReviewed: z.boolean().optional(),
    isHidden: z.boolean().optional(),
    isLocked: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
    sort: z.enum(["newest", "oldest", "votes", "updated"]).default("votes"),
    limit: z.number().int().min(1).max(100).default(25),
  })
  .strict();

export const getFeedbackIssueInputSchema = z
  .object({
    issueId: z.string().min(1),
  })
  .strict();

export const listFeedbackResourcesInputSchema = z
  .object({
    includeInactiveApps: z.boolean().default(false),
  })
  .strict();

const issuePatchSchema = z
  .object({
    title: z.string().trim().min(5).max(200).optional(),
    body: z.string().trim().min(20).max(10_000).optional(),
    type: issueTypeSchema.optional(),
    status: issueStatusSchema.optional(),
    classification: classificationSchema.optional(),
    assignedToMemberId: z.string().min(1).nullable().optional(),
    isHidden: z.boolean().optional(),
    isLocked: z.boolean().optional(),
    isReviewed: z.boolean().optional(),
  })
  .strict();

const createIssueOperationSchema = z
  .object({
    operation: z.literal("create_issue"),
    appId: z.string().min(1),
    type: issueTypeSchema,
    title: z.string().trim().min(5).max(200),
    body: z.string().trim().min(20).max(10_000),
  })
  .strict();

const updateIssueOperationSchema = z
  .object({
    operation: z.literal("update_issue"),
    issueId: z.string().min(1),
    patch: issuePatchSchema.refine((value) => Object.keys(value).length > 0, {
      message: "At least one issue field must change",
    }),
  })
  .strict();

const addReplyOperationSchema = z
  .object({
    operation: z.literal("add_reply"),
    issueId: z.string().min(1),
    kind: z.enum(["public_comment", "helpdesk_reply", "internal_note"]),
    body: z.string().trim().min(1).max(5_000),
    sendEmail: z.boolean().default(false),
    patch: issuePatchSchema.omit({ title: true, body: true }).optional(),
  })
  .strict();

const mergeOperationSchema = z
  .object({
    operation: z.literal("merge_duplicate"),
    canonicalIssueId: z.string().min(1),
    duplicateIssueId: z.string().min(1),
  })
  .strict();

const bulkUpdateOperationSchema = z
  .object({
    operation: z.literal("bulk_update"),
    selectionId: z.string().min(1),
    patch: issuePatchSchema
      .omit({ title: true, body: true })
      .refine((value) => Object.keys(value).length > 0, {
        message: "At least one bulk field must change",
      }),
  })
  .strict();

const bulkReplyOperationSchema = z
  .object({
    operation: z.literal("bulk_reply"),
    selectionId: z.string().min(1),
    kind: z.enum(["public_comment", "helpdesk_reply", "internal_note"]),
    body: z.string().trim().min(1).max(5_000),
    sendEmail: z.boolean().default(false),
    patch: issuePatchSchema.omit({ title: true, body: true }).optional(),
  })
  .strict();

export const prepareFeedbackOperationInputSchema = z.discriminatedUnion(
  "operation",
  [
    createIssueOperationSchema,
    updateIssueOperationSchema,
    addReplyOperationSchema,
    mergeOperationSchema,
    bulkUpdateOperationSchema,
    bulkReplyOperationSchema,
  ],
);

export const executeFeedbackOperationInputSchema = z
  .object({
    proposalId: z.string().min(1),
    proposalHash: z.string().regex(/^[a-f0-9]{64}$/i),
  })
  .strict();

export const agentActionRequestSchema = z
  .object({
    action: z.enum(FEEDBACK_AGENT_ACTIONS),
    actor: z
      .object({
        email: z.string().email(),
        tenantId: z.string().min(1),
      })
      .strict(),
    context: z
      .object({
        sidecarSessionId: z.string().min(1).max(200),
        threadId: z.string().min(1),
        runId: z.string().min(1),
        turnId: z.string().min(1),
        approvedToolCallKey: z.string().min(1).optional(),
      })
      .strict(),
    idempotencyKey: z.string().min(12).max(200),
    input: z.unknown(),
  })
  .strict();

export const consumeAgentSessionTicketSchema = z
  .object({
    ticket: z.string().min(32).max(512),
  })
  .strict();

export const createAgentSessionTicketSchema = z
  .object({
    expectedGeneration: z.number().int().nonnegative(),
  })
  .strict();

export const validateAgentSidecarSessionSchema = z
  .object({
    sessionId: z.string().min(1).max(200),
    actor: z
      .object({
        email: z.string().email(),
        tenantId: z.string().min(1),
      })
      .strict(),
  })
  .strict();

export type AgentActionRequest = z.infer<typeof agentActionRequestSchema>;
export type QueryFeedbackInput = z.infer<typeof queryFeedbackInputSchema>;
export type PrepareFeedbackOperationInput = z.infer<
  typeof prepareFeedbackOperationInputSchema
>;
