import {
  agentActionRequestSchema,
  dispatchAgentAction,
  verifyAgentBridgeRequest,
} from "@/modules/agent-native";
import {
  agentJsonError,
  agentJsonOk,
  readAgentRequestBody,
  validationError,
} from "@/modules/agent-native/errors";

export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  try {
    const { action } = await context.params;
    const rawBody = await readAgentRequestBody(request);
    await verifyAgentBridgeRequest(request, rawBody, action);
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw validationError("Agent action body must be valid JSON");
    }
    const input = agentActionRequestSchema.parse(body);
    if (input.action !== action)
      throw validationError(
        "Agent action route does not match the request body",
      );
    return agentJsonOk(await dispatchAgentAction(input), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return agentJsonError(error);
  }
}
