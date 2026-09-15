import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  resolveFeedbackAgentActor,
  resolveFeedbackAgentActorFromCurrentUser,
} from "./access";
import { sha256 } from "./bridge-signing";
import { configurationError, conflictError, unauthorizedError } from "./errors";
import { portalOrigin } from "@/lib/install-config";

const TICKET_TTL_MS = 60_000;
const SIDECAR_SESSION_TTL_MS = 15 * 60_000;
const SERIALIZABLE_RETRY_LIMIT = 2;

export function agentSidecarLaunchUrl(ticket: string) {
  const relativePath = `/agent-native/session-exchange?ticket=${encodeURIComponent(ticket)}`;
  const configured = process.env.FEEDBACK_AGENT_SIDECAR_URL?.trim();
  if (!configured) return relativePath;
  const sidecarUrl = new URL(configured);
  const appOrigin = portalOrigin();
  if (
    sidecarUrl.origin !== appOrigin || sidecarUrl.pathname !== "/agent-native" || sidecarUrl.search || sidecarUrl.hash || sidecarUrl.username || sidecarUrl.password
  ) {
    throw configurationError(
      "Production Feedback Agent must use the Feedback Portal origin",
    );
  }
  if (
    sidecarUrl.protocol !== "https:" && process.env.NODE_ENV === "production"
  ) {
    throw configurationError(
      "Production Feedback Agent requires HTTPS",
    );
  }
  return `${sidecarUrl.toString().replace(/\/$/, "")}/session-exchange?ticket=${encodeURIComponent(ticket)}`;
}

export async function getAgentAccessGeneration(userId: string) {
  return (
    await db.feedbackAgentAccessState.upsert({
      where: { userId },
      create: { userId, generation: 0 },
      update: {},
      select: { generation: true },
    })
  ).generation;
}

export async function createAgentSessionTicket(
  user: CurrentUser,
  expectedGeneration: number,
) {
  const actor = resolveFeedbackAgentActorFromCurrentUser(user);
  const ticket = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TICKET_TTL_MS);
  await runSerializableSessionMutation(async (tx) => {
    await lockAccessGeneration(tx, actor.userId, expectedGeneration);
    await invalidateAccess(tx, actor.userId, new Date());
    await tx.feedbackAgentSessionTicket.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        tokenHash: sha256(ticket),
        expiresAt,
        accessGeneration: expectedGeneration,
      },
    });
  });
  return { ticket, expiresAt: expiresAt.toISOString() };
}

export async function consumeAgentSessionTicket(ticket: string) {
  const record = await db.feedbackAgentSessionTicket.findUnique({
    where: { tokenHash: sha256(ticket) },
    include: { user: { select: { id: true, email: true } } },
  });
  if (
    !record ||
    record.consumedAt ||
    record.invalidatedAt ||
    record.expiresAt.getTime() <= Date.now()
  ) {
    throw unauthorizedError(
      "Feedback Agent session ticket is invalid or expired",
    );
  }
  const actor = await resolveFeedbackAgentActor({
    email: record.user.email,
    tenantId: record.tenantId,
    expectedUserId: record.user.id,
  });
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SIDECAR_SESSION_TTL_MS);
  let sidecarSession: { id: string; expiresAt: Date };
  try {
    sidecarSession = await db.$transaction(
      async (tx) => {
        await lockAccessGeneration(tx, actor.userId, record.accessGeneration);
        const consumed = await tx.feedbackAgentSessionTicket.updateMany({
          where: {
            id: record.id,
            consumedAt: null,
            invalidatedAt: null,
            expiresAt: { gt: now },
          },
          data: { consumedAt: now },
        });
        if (consumed.count !== 1)
          throw conflictError(
            "Feedback Agent session ticket was consumed or invalidated",
          );
        return tx.feedbackAgentSidecarSession.create({
          data: {
            tenantId: actor.tenantId,
            userId: actor.userId,
            ticketId: record.id,
            expiresAt,
            accessGeneration: record.accessGeneration,
          },
          select: { id: true, expiresAt: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (persistenceErrorCode(error) === "P2034")
      throw unauthorizedError(
        "Feedback Agent session ticket was invalidated during exchange",
      );
    throw error;
  }
  return {
    sessionId: sidecarSession.id,
    expiresAt: sidecarSession.expiresAt.toISOString(),
    session: {
      userId: actor.userId,
      email: actor.email,
      name: actor.name ?? actor.email,
      orgId: actor.tenantId,
      orgRole: actor.orgRole,
    },
  };
}

export async function validateAgentSidecarSession(input: {
  sessionId: string;
  email: string;
  tenantId: string;
}) {
  const record = await db.feedbackAgentSidecarSession.findFirst({
    where: {
      id: input.sessionId,
      tenantId: input.tenantId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
      user: { email: { equals: input.email, mode: "insensitive" } },
    },
    select: {
      userId: true,
      tenantId: true,
      accessGeneration: true,
      user: {
        select: {
          email: true,
          feedbackAgentAccessState: { select: { generation: true } },
        },
      },
    },
  });
  if (
    !record ||
    record.user.feedbackAgentAccessState?.generation !== record.accessGeneration
  ) {
    throw unauthorizedError(
      "Feedback Agent session is invalid, expired, or revoked",
    );
  }
  const actor = await resolveFeedbackAgentActor({
    email: record.user.email,
    tenantId: record.tenantId,
    expectedUserId: record.userId,
  });
  return {
    userId: actor.userId,
    email: actor.email,
    name: actor.name ?? actor.email,
    orgId: actor.tenantId,
    orgRole: actor.orgRole,
  };
}

export async function revokeAgentSidecarSessions(userId: string) {
  return runSerializableSessionMutation(async (tx) => {
    const state = await tx.feedbackAgentAccessState.upsert({
      where: { userId },
      create: { userId, generation: 1 },
      update: { generation: { increment: 1 } },
      select: { generation: true },
    });
    const revoked = await invalidateAccess(tx, userId, new Date());
    return { generation: state.generation, ...revoked };
  });
}

async function invalidateAccess(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
) {
  const [tickets, sessions] = await Promise.all([
    tx.feedbackAgentSessionTicket.updateMany({
      where: { userId, consumedAt: null, invalidatedAt: null },
      data: { invalidatedAt: now },
    }),
    tx.feedbackAgentSidecarSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);
  return { invalidatedTickets: tickets.count, revokedSessions: sessions.count };
}

async function lockAccessGeneration(
  tx: Prisma.TransactionClient,
  userId: string,
  expected: number,
) {
  await tx.feedbackAgentAccessState.upsert({
    where: { userId },
    create: { userId, generation: 0 },
    update: {},
  });
  const rows = await tx.$queryRaw<
    Array<{ generation: number }>
  >`SELECT generation FROM feedback_agent_access_states WHERE user_id = ${userId} FOR UPDATE`;
  if (rows[0]?.generation !== expected)
    throw conflictError("Feedback Agent access changed; refresh and try again");
}

async function runSerializableSessionMutation<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt <= SERIALIZABLE_RETRY_LIMIT; attempt += 1) {
    try {
      return await db.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (
        persistenceErrorCode(error) !== "P2034" ||
        attempt === SERIALIZABLE_RETRY_LIMIT
      )
        throw error;
    }
  }
  throw new Error("Unreachable session transaction state");
}

function persistenceErrorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code)
    : null;
}
