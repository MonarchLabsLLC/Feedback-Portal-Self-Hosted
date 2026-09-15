import {
  revokeAgentSidecarSessions,
  validateAgentSidecarSession,
  validateAgentSidecarSessionSchema,
  verifyAgentBridgeRequest,
} from "@/modules/agent-native";
import {
  agentJsonError,
  agentJsonOk,
  readAgentRequestBody,
} from "@/modules/agent-native/errors";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const rawBody = await readAgentRequestBody(request);
    await verifyAgentBridgeRequest(request, rawBody, "revoke-sidecar-session");
    const input = validateAgentSidecarSessionSchema.parse(JSON.parse(rawBody));
    const actor = await validateAgentSidecarSession({
      sessionId: input.sessionId,
      ...input.actor,
    });
    await revokeAgentSidecarSessions(actor.userId);
    return agentJsonOk(
      { revoked: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return agentJsonError(error);
  }
}
