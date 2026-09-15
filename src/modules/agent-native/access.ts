import "server-only";
import { UserRole } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { forbiddenError, unauthorizedError } from "./errors";

const STAFF_ROLES = new Set<UserRole>([
  UserRole.support,
  UserRole.admin,
  UserRole.superadmin,
]);

export type FeedbackAgentActor = {
  tenantId: string;
  userId: string;
  email: string;
  name: string | null;
  role: UserRole;
  orgRole: "member" | "admin";
};

function enabled(name: string) {
  return ["1", "true", "yes", "on"].includes(
    (process.env[name] ?? "").trim().toLowerCase(),
  );
}

export const isFeedbackAgentEnabled = () => enabled("FEEDBACK_AGENT_ENABLED");
export const areFeedbackAgentWritesEnabled = () =>
  enabled("FEEDBACK_AGENT_WRITES_ENABLED");
export const areFeedbackAgentConsequentialActionsEnabled = () =>
  enabled("FEEDBACK_AGENT_CONSEQUENTIAL_ENABLED");

function actorFromUser(user: {
  id: string;
  tenantId: string;
  email: string;
  name: string | null;
  role: UserRole;
}): FeedbackAgentActor {
  if (!STAFF_ROLES.has(user.role))
    throw forbiddenError("Feedback Agent is available to staff only");
  const allowedTenants = (process.env.FEEDBACK_AGENT_ALLOWED_TENANT_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (allowedTenants.length && !allowedTenants.includes(user.tenantId))
    throw forbiddenError("Feedback Agent is not enabled for this tenant");
  return {
    tenantId: user.tenantId,
    userId: user.id,
    email: user.email.trim().toLowerCase(),
    name: user.name,
    role: user.role,
    orgRole: user.role === UserRole.support ? "member" : "admin",
  };
}

export function resolveFeedbackAgentActorFromCurrentUser(
  user: CurrentUser,
): FeedbackAgentActor {
  if (!isFeedbackAgentEnabled())
    throw forbiddenError("Feedback Agent is disabled");
  return actorFromUser({
    id: user.dbUserId,
    tenantId: user.tenantId,
    email: user.email,
    name: user.name,
    role: user.role,
  });
}

export async function resolveFeedbackAgentActor(input: {
  email: string;
  tenantId: string;
  expectedUserId?: string;
}): Promise<FeedbackAgentActor> {
  if (!isFeedbackAgentEnabled())
    throw forbiddenError("Feedback Agent is disabled");
  const user = await db.user.findFirst({
    where: {
      tenantId: input.tenantId,
      email: { equals: input.email.trim(), mode: "insensitive" },
      ...(input.expectedUserId ? { id: input.expectedUserId } : {}),
    },
    select: { id: true, tenantId: true, email: true, name: true, role: true },
  });
  if (!user)
    throw unauthorizedError(
      "The linked Feedback Portal user is no longer available",
    );
  return actorFromUser(user);
}

export function assertFeedbackAgentWriteAccess(actor: FeedbackAgentActor) {
  if (!STAFF_ROLES.has(actor.role))
    throw forbiddenError("Staff access is required");
  if (!areFeedbackAgentWritesEnabled())
    throw forbiddenError("Feedback Agent writes are disabled");
}

export function assertFeedbackAgentExecutionAccess(actor: FeedbackAgentActor) {
  assertFeedbackAgentWriteAccess(actor);
  if (!areFeedbackAgentConsequentialActionsEnabled())
    throw forbiddenError("Feedback Agent consequential actions are disabled");
}

export function assertCanEditIssueContent(actor: FeedbackAgentActor) {
  if (actor.role !== UserRole.admin && actor.role !== UserRole.superadmin) {
    throw forbiddenError(
      "Only administrators can edit issue titles or descriptions",
    );
  }
}
