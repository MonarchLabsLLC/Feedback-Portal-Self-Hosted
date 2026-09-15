import { resolveAiConfiguration } from "@/lib/ai/settings";
import { validateAgentSidecarSession, validateAgentSidecarSessionSchema, verifyAgentBridgeRequest } from "@/modules/agent-native";
import { agentJsonError, agentJsonOk, readAgentRequestBody, configurationError } from "@/modules/agent-native/errors";
export const runtime = "nodejs";
// Server-to-server only. The signed actor, consumed nonce and fresh product-side
// session validation are mandatory; this endpoint is not an Agent Native action.
export async function POST(request: Request) {
  try {
    const raw = await readAgentRequestBody(request);
    await verifyAgentBridgeRequest(request, raw, "resolve-ai-configuration");
    const input = validateAgentSidecarSessionSchema.parse(JSON.parse(raw));
    const session = await validateAgentSidecarSession({ sessionId: input.sessionId, email: input.actor.email, tenantId: input.actor.tenantId });
    const config = await resolveAiConfiguration(session.orgId);
    if (!config.openrouterKey) throw configurationError("Optional OpenRouter assistance is not configured.");
    return agentJsonOk({ provider: "openrouter", model: config.agentModel, apiKey: config.openrouterKey, source: config.source }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return agentJsonError(error); }
}
