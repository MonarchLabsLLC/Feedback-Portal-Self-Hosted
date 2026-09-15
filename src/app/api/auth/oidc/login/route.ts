import { NextRequest, NextResponse } from "next/server";
import * as oidc from "openid-client";
import { authorizationUrl } from "@/lib/oidc";
import { getSessionForResponse } from "@/lib/session";
import { authenticationConfigured, safeReturnTo } from "@/lib/install-config";
export async function GET(request: NextRequest) {
  if (!authenticationConfigured()) return NextResponse.json({ error: "Authentication is not configured. Follow OIDC setup in INSTALL.md." }, { status: 503 });
  try {
    const state = oidc.randomState(), nonce = oidc.randomNonce(), verifier = oidc.randomPKCECodeVerifier();
    const response = NextResponse.redirect(await authorizationUrl(state, nonce, verifier));
    const session = await getSessionForResponse(request, response);
    session.oauthState = state; session.oauthNonce = nonce; session.oauthCodeVerifier = verifier; session.oauthExpiresAt = Date.now()+5*60*1000;
    session.returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo")); await session.save(); return response;
  } catch { return NextResponse.json({ error: "Unable to start OIDC login. Check issuer, client, callback, and session setup." }, { status: 503 }); }
}
