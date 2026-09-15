import { NextRequest, NextResponse } from "next/server";
import { clearSessionOnResponse, getCurrentSession } from "@/lib/session";
import { getLogoutUrl } from "@/lib/oidc";
import { getCurrentUser } from "@/lib/auth";
import { isFeedbackAgentEnabled } from "@/modules/agent-native/access";
import { revokeAgentSidecarSessions } from "@/modules/agent-native/session-tickets";
import { FEEDBACK_AGENT_SESSION_COOKIE } from "@/modules/agent-native/constants";
import { portalOrigin } from "@/lib/install-config";
export async function GET(request: NextRequest) {
  try {
    if (isFeedbackAgentEnabled()) { const user = await getCurrentUser(); if (user) await revokeAgentSidecarSessions(user.dbUserId); }
    const session = await getCurrentSession();
    let destination = portalOrigin()+"/login";
    if (session?.authProvider === "oidc") { try { destination = await getLogoutUrl(destination) || destination; } catch { /* Local revocation must still complete. */ } }
    const response = NextResponse.redirect(destination);
    response.cookies.set(FEEDBACK_AGENT_SESSION_COOKIE, "", { path: "/agent-native", httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", maxAge: 0 });
    await clearSessionOnResponse(request, response);
    return response;
  } catch { return NextResponse.json({ success: false, error: "Secure sign-out could not complete. Please try again." }, { status: 503 }); }
}
