import {
  validateAgentSidecarSession,
  validateAgentSidecarSessionSchema,
  verifyAgentBridgeRequest,
} from "@/modules/agent-native";
import {
  agentJsonError,
  agentJsonOk,
  readAgentRequestBody,
  validationError,
} from "@/modules/agent-native/errors";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const rawBody = await readAgentRequestBody(request);
    await verifyAgentBridgeRequest(
      request,
      rawBody,
      "validate-sidecar-session",
    );
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw validationError("Sidecar session body must be valid JSON");
    }
    const input = validateAgentSidecarSessionSchema.parse(body);
    return agentJsonOk(
      {
        session: await validateAgentSidecarSession({
          sessionId: input.sessionId,
          email: input.actor.email,
          tenantId: input.actor.tenantId,
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return agentJsonError(error);
  }
}
