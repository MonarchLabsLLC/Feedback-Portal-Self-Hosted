import { getIronSession, type IronSession } from "iron-session";
import { cookies } from "next/headers";
import { authenticationConfigured, developmentLoginEnabled } from "./install-config";
export interface SessionData {
  userId?: string; email?: string; name?: string; expiresAt?: number; authProvider?: "oidc" | "dev";
  oauthState?: string; oauthNonce?: string; oauthCodeVerifier?: string; oauthExpiresAt?: number; returnTo?: string;
}
function options() {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) throw new Error("Set an independent SESSION_SECRET of at least 32 characters");
  return { password, cookieName: "feedback_session", ttl: 8*3600, cookieOptions: { path: "/", secure: process.env.NODE_ENV === "production", httpOnly: true, sameSite: "lax" as const, maxAge: 8*3600 } };
}
export function getSessionForResponse(request: Request, response: Response): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(request as Parameters<typeof getIronSession>[0], response as Parameters<typeof getIronSession>[1], options() as Parameters<typeof getIronSession>[2]);
}
export async function getSession() { return getIronSession<SessionData>(await cookies(), options()); }
export async function setSessionOnResponse(request: Request, response: Response, data: SessionData) {
  const session = await getSessionForResponse(request, response);
  delete session.oauthState; delete session.oauthNonce; delete session.oauthCodeVerifier; delete session.oauthExpiresAt; delete session.returnTo;
  Object.assign(session, data); await session.save();
}
export async function clearSessionOnResponse(request: Request, response: Response) { (await getSessionForResponse(request, response)).destroy(); }
export async function getCurrentSession(): Promise<SessionData | null> {
  try {
    const session = await getSession();
    if (!session.userId || !session.expiresAt || session.expiresAt <= Math.floor(Date.now()/1000)) return null;
    if (session.authProvider === "dev" ? !developmentLoginEnabled() : session.authProvider !== "oidc" || !authenticationConfigured()) return null;
    return { userId: session.userId, email: session.email, name: session.name, expiresAt: session.expiresAt, authProvider: session.authProvider };
  } catch { return null; }
}
export async function setSession(data: SessionData) { const session = await getSession(); Object.assign(session, data); await session.save(); }
export async function clearSession() { (await getSession()).destroy(); }
