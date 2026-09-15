import { getCurrentUser } from "@/lib/auth";
import { FEEDBACK_AGENT_SESSION_COOKIE } from "@/modules/agent-native/constants";
import {
  agentJsonError,
  agentJsonOk,
  assertFeedbackAgentBrowserOrigin,
  unauthorizedError,
} from "@/modules/agent-native/errors";
import { revokeAgentSidecarSessions } from "@/modules/agent-native/session-tickets";

export const runtime = "nodejs";
export async function DELETE(request: Request) {
  try {
    assertFeedbackAgentBrowserOrigin(request);
    const user = await getCurrentUser();
    if (!user) throw unauthorizedError();
    const response = agentJsonOk(
      await revokeAgentSidecarSessions(user.dbUserId),
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(FEEDBACK_AGENT_SESSION_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/agent-native",
      expires: new Date(0),
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return agentJsonError(error);
  }
}
