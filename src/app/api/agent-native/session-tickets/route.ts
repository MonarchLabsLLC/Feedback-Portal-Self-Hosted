import { getCurrentUser } from "@/lib/auth";
import {
  agentSidecarLaunchUrl,
  createAgentSessionTicket,
  createAgentSessionTicketSchema,
} from "@/modules/agent-native";
import {
  agentJsonError,
  agentJsonOk,
  assertFeedbackAgentBrowserOrigin,
  unauthorizedError,
  validationError,
} from "@/modules/agent-native/errors";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    assertFeedbackAgentBrowserOrigin(request);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw validationError("Agent session ticket body must be valid JSON");
    }
    const input = createAgentSessionTicketSchema.parse(body);
    const user = await getCurrentUser();
    if (!user) throw unauthorizedError();
    const ticket = await createAgentSessionTicket(
      user,
      input.expectedGeneration,
    );
    return agentJsonOk(
      {
        launchUrl: agentSidecarLaunchUrl(ticket.ticket),
        expiresAt: ticket.expiresAt,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return agentJsonError(error);
  }
}
