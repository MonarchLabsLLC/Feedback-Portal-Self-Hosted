import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { setSessionOnResponse } from "@/lib/session";
import { assertSameOrigin, developmentLoginEnabled, installationSlug } from "@/lib/install-config";
export async function POST(request: NextRequest) {
  if (!developmentLoginEnabled()) return NextResponse.json({ error: "Development login is disabled" }, { status: 403 });
  try {
    assertSameOrigin(request);
    const tenant = await db.tenant.findUnique({ where: { slug: installationSlug() } });
    const user = tenant && await db.user.findUnique({ where: { tenantId_email: { tenantId: tenant.id, email: process.env.DEV_LOGIN_EMAIL!.trim().toLowerCase() } } });
    if (!user) return NextResponse.json({ error: "Create the configured development identity using local database tools first. Login never creates an account." }, { status: 404 });
    const response = NextResponse.json({ success: true });
    await setSessionOnResponse(request, response, { userId: user.authProviderId || user.id, email: user.email, name: user.name || "Developer", authProvider: "dev", expiresAt: Math.floor(Date.now()/1000)+3600 }); return response;
  } catch { return NextResponse.json({ error: "Development login rejected" }, { status: 403 }); }
}
