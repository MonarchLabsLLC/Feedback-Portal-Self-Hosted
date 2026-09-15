import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const isApiRoute = req.nextUrl.pathname.startsWith("/api");
  const isLandingPage = req.nextUrl.pathname === "/landing" || req.nextUrl.pathname === "/login";
  const isPublicAsset = req.nextUrl.pathname.match(/\.(ico|png|jpg|jpeg|svg|css|js)$/);
  const isRscRequest =
    req.nextUrl.searchParams.has("_rsc") ||
    req.headers.has("next-router-prefetch") ||
    req.headers.get("x-middleware-prefetch") === "1" ||
    req.headers.get("rsc") === "1";
  const accept = req.headers.get("accept") || "";
  const secFetchDest = req.headers.get("sec-fetch-dest");
  const isDocumentRequest = secFetchDest === "document" || accept.includes("text/html");

  // Allow API routes, landing page, and public assets to pass through
  if (isApiRoute || isLandingPage || isPublicAsset) {
    return NextResponse.next();
  }

  // Check for session cookie - require a real portal session in all environments
  const sessionCookie = req.cookies.get("feedback_session");
  const hasSession = !!sessionCookie;

  if (!hasSession) {
    // Do not redirect RSC/prefetch/data requests cross-origin; this causes CORS loops.
    // Let AuthGuard perform a top-level browser redirect for unauthenticated users.
    if (isRscRequest || !isDocumentRequest) {
      return NextResponse.next();
    }
    const loginUrl = new URL("/login", req.nextUrl.origin);
    loginUrl.searchParams.set(
      "returnTo",
      `${req.nextUrl.pathname}${req.nextUrl.search}`
    );
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
