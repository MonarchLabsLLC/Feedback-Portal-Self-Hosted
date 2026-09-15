import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveFeedbackAgentActorFromCurrentUser } from "@/modules/agent-native/access";
import {
  agentJsonError,
  agentJsonOk,
  unauthorizedError,
} from "@/modules/agent-native/errors";

export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) throw unauthorizedError();
    const actor = resolveFeedbackAgentActorFromCurrentUser(user);
    const proposals = await db.feedbackAgentActionProposal.findMany({
      where: { tenantId: actor.tenantId, createdById: actor.userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        status: true,
        proposalHash: true,
        expiresAt: true,
        createdAt: true,
        preview: true,
        execution: { select: { result: true } },
      },
    });
    return agentJsonOk(proposals, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return agentJsonError(error);
  }
}
