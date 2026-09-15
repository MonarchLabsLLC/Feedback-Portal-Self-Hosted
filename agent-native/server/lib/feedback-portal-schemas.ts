import { z } from "zod";

const issueType = z.enum(["critical", "bug", "feature"]);
const issueStatus = z.enum(["open", "investigating", "planned", "in_progress", "back_burner", "shipped", "wont_fix"]);
const classification = z.enum(["public_ticket", "helpdesk_ticket"]);

export const queryFeedbackSchema = z.object({
  text: z.string().trim().min(2).max(500).optional(),
  searchMode: z.enum(["keyword", "semantic", "hybrid"]).default("keyword"),
  appIds: z.array(z.string().min(1)).max(50).optional(), types: z.array(issueType).max(3).optional(),
  statuses: z.array(issueStatus).max(7).optional(), classifications: z.array(classification).max(2).optional(),
  assignedToMemberIds: z.array(z.string().min(1)).max(50).optional(), unassigned: z.boolean().optional(),
  createdFrom: z.string().datetime({ offset: true }).optional(), createdTo: z.string().datetime({ offset: true }).optional(),
  updatedFrom: z.string().datetime({ offset: true }).optional(), updatedTo: z.string().datetime({ offset: true }).optional(),
  minimumVotes: z.number().int().min(0).max(1_000_000).optional(), isReviewed: z.boolean().optional(), isHidden: z.boolean().optional(), isLocked: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(100)).max(20).optional(), sort: z.enum(["newest", "oldest", "votes", "updated"]).default("votes"),
  limit: z.number().int().min(1).max(100).default(25),
}).strict();

export const getFeedbackIssueSchema = z.object({ issueId: z.string().min(1) }).strict();
export const listFeedbackResourcesSchema = z.object({ includeInactiveApps: z.boolean().default(false) }).strict();

const issuePatch = z.object({
  title: z.string().trim().min(5).max(200).optional(), body: z.string().trim().min(20).max(10_000).optional(),
  type: issueType.optional(), status: issueStatus.optional(), classification: classification.optional(),
  assignedToMemberId: z.string().min(1).nullable().optional(), isHidden: z.boolean().optional(), isLocked: z.boolean().optional(), isReviewed: z.boolean().optional(),
}).strict();

const operationValidationSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create_issue"), appId: z.string().min(1), type: issueType, title: z.string().trim().min(5).max(200), body: z.string().trim().min(20).max(10_000) }).strict(),
  z.object({ operation: z.literal("update_issue"), issueId: z.string().min(1), patch: issuePatch.refine((value) => Object.keys(value).length > 0) }).strict(),
  z.object({ operation: z.literal("add_reply"), issueId: z.string().min(1), kind: z.enum(["public_comment", "helpdesk_reply", "internal_note"]), body: z.string().trim().min(1).max(5_000), sendEmail: z.boolean().default(false), patch: issuePatch.omit({ title: true, body: true }).optional() }).strict(),
  z.object({ operation: z.literal("merge_duplicate"), canonicalIssueId: z.string().min(1), duplicateIssueId: z.string().min(1) }).strict(),
  z.object({ operation: z.literal("bulk_update"), selectionId: z.string().min(1), patch: issuePatch.omit({ title: true, body: true }).refine((value) => Object.keys(value).length > 0) }).strict(),
  z.object({ operation: z.literal("bulk_reply"), selectionId: z.string().min(1), kind: z.enum(["public_comment", "helpdesk_reply", "internal_note"]), body: z.string().trim().min(1).max(5_000), sendEmail: z.boolean().default(false), patch: issuePatch.omit({ title: true, body: true }).optional() }).strict(),
]);

// Agent Native's native tool registry requires a top-level object JSON schema.
// Keep exact discriminated operation validation at runtime, without publishing
// a top-level union that the framework silently omits from the tool surface.
export const prepareFeedbackOperationSchema = z.object({
  operation: z.enum(["create_issue", "update_issue", "add_reply", "merge_duplicate", "bulk_update", "bulk_reply"]),
  appId: z.string().min(1).optional(), issueId: z.string().min(1).optional(), selectionId: z.string().min(1).optional(),
  canonicalIssueId: z.string().min(1).optional(), duplicateIssueId: z.string().min(1).optional(),
  type: issueType.optional(), title: z.string().trim().min(5).max(200).optional(),
  body: z.string().trim().min(1).max(10_000).optional(),
  kind: z.enum(["public_comment", "helpdesk_reply", "internal_note"]).optional(),
  sendEmail: z.boolean().optional(), patch: issuePatch.optional(),
}).strict().superRefine((value, context) => {
  const parsed = operationValidationSchema.safeParse(value);
  if (!parsed.success) for (const issue of parsed.error.issues) context.addIssue({ code: "custom", message: issue.message, path: issue.path });
});

export const executeFeedbackOperationSchema = z.object({ proposalId: z.string().min(1), proposalHash: z.string().regex(/^[a-f0-9]{64}$/i) }).strict();
