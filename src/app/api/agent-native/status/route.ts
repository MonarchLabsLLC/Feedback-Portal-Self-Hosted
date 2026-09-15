import { getCurrentUser } from "@/lib/auth";
import { resolveFeedbackAgentActorFromCurrentUser } from "@/modules/agent-native/access";
import { agentJsonOk } from "@/modules/agent-native/errors";
import { getAgentAccessGeneration } from "@/modules/agent-native/session-tickets";

export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) throw new Error("Unauthorized");
    const actor = resolveFeedbackAgentActorFromCurrentUser(user);
    return agentJsonOk(
      {
        enabled: true,
        accessGeneration: await getAgentAccessGeneration(actor.userId),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return agentJsonOk(
      { enabled: false, accessGeneration: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
