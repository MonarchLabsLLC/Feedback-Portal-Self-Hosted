import { NextRequest, NextResponse } from "next/server";
import { exchangeAuthorizationCode, validatedIdentity } from "@/lib/oidc";
import { getSession, setSessionOnResponse } from "@/lib/session";
import { provisionOidcUser } from "@/lib/oidc-provisioning";
import { portalOrigin, safeReturnTo } from "@/lib/install-config";
export async function GET(request: NextRequest) {
  try {
    const session = await getSession(), state = request.nextUrl.searchParams.get("state");
    if (!state || state !== session.oauthState || !session.oauthNonce || !session.oauthCodeVerifier || !session.oauthExpiresAt || session.oauthExpiresAt <= Date.now()) return NextResponse.json({ error: "Expired or invalid login attempt. Start a new sign-in." }, { status: 401 });
    const nonce = session.oauthNonce, verifier = session.oauthCodeVerifier, returnTo = safeReturnTo(session.returnTo);
    delete session.oauthState; delete session.oauthNonce; delete session.oauthCodeVerifier; delete session.oauthExpiresAt; delete session.returnTo; await session.save();
    const tokens = await exchangeAuthorizationCode(request.nextUrl.searchParams, state, nonce, verifier), identity = validatedIdentity(tokens.claims());
    const user = await provisionOidcUser(identity);
    const response = NextResponse.redirect(portalOrigin()+returnTo);
    await setSessionOnResponse(request, response, { userId: identity.userId, email: user.email, name: user.name || "User", authProvider: "oidc", expiresAt: Math.min(Math.floor(Date.now()/1000)+8*3600, tokens.claims()?.exp || Math.floor(Date.now()/1000)+3600) });
    return response;
  } catch { return NextResponse.json({ error: "Sign-in rejected. Verify OIDC setup and verified-email claims, then start a new sign-in." }, { status: 401 }); }
}
