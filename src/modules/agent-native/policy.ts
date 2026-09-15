import { FEEDBACK_AGENT_MAX_SELECTION } from "./constants";

export const isFeedbackAgentStaffRole = (role: string) =>
  ["support", "admin", "superadmin"].includes(role);
export const selectionCanBeActionable = (count: number, mode: string) =>
  mode !== "semantic" && count > 0 && count <= FEEDBACK_AGENT_MAX_SELECTION;

export function selectionBindingError(
  selection: {
    tenantId: string;
    createdById: string;
    threadId: string;
    expiresAt: Date;
    actionable: boolean;
    matchedCount: number;
    snapshots: unknown;
  },
  actor: { tenantId: string; userId: string },
  threadId: string,
  now = new Date(),
) {
  if (
    selection.tenantId !== actor.tenantId ||
    selection.createdById !== actor.userId ||
    selection.threadId !== threadId
  )
    return "Selection belongs to another tenant, actor, or conversation";
  if (selection.expiresAt <= now) return "Selection expired";
  if (
    !selection.actionable ||
    !Array.isArray(selection.snapshots) ||
    selection.matchedCount !== selection.snapshots.length ||
    selection.matchedCount < 1 ||
    selection.matchedCount > FEEDBACK_AGENT_MAX_SELECTION
  )
    return "Selection is not an exact actionable cohort of 200 issues or fewer";
  return null;
}

export function resourceSnapshotIsFresh(
  snapshot: { updatedAt: string; canonicalIssueId: string | null },
  current: { updatedAt: Date; canonicalIssueId: string | null } | null,
) {
  return Boolean(
    current &&
    current.updatedAt.toISOString() === snapshot.updatedAt &&
    current.canonicalIssueId === snapshot.canonicalIssueId,
  );
}
