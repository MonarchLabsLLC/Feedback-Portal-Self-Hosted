import {
  consumeAgentSessionTicket,
  consumeAgentSessionTicketSchema,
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
    await verifyAgentBridgeRequest(request, rawBody, "consume-session-ticket");
    let body: unknown;
    try {
      body = JSON.parse(rawBody);
    } catch {
      throw validationError("Session ticket body must be valid JSON");
    }
    const input = consumeAgentSessionTicketSchema.parse(body);
    return agentJsonOk(await consumeAgentSessionTicket(input.ticket), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return agentJsonError(error);
  }
}
