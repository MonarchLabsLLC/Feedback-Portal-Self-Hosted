import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/install-config";
import { clearAiSettings, maskedAiSettings, settingFields, updateAiSettings } from "@/lib/ai/settings";
import { z } from "zod";
async function admin() { const user = await getCurrentUser(); return user && ["admin", "superadmin"].includes(user.role) ? user : null; }
const headers = { "Cache-Control": "no-store" };
export async function GET() {
  const user = await admin(); if (!user) return NextResponse.json({ success: false, error: "Administrator access required" }, { status: 403, headers });
  try { return NextResponse.json({ success: true, data: await maskedAiSettings(user.tenantId) }, { headers }); }
  catch { return NextResponse.json({ success: false, error: "AI settings unavailable. Check the deployment encryption key." }, { status: 503, headers }); }
}
export async function PUT(request: NextRequest) {
  const user = await admin(); if (!user) return NextResponse.json({ success: false, error: "Administrator access required" }, { status: 403, headers });
  try { assertSameOrigin(request); return NextResponse.json({ success: true, data: await updateAiSettings(user.tenantId, await request.json()) }, { headers }); }
  catch { return NextResponse.json({ success: false, error: "Settings rejected. Check inputs, origin, and credential persistence configuration." }, { status: 400, headers }); }
}
export async function DELETE(request: NextRequest) {
  const user = await admin(); if (!user) return NextResponse.json({ success: false, error: "Administrator access required" }, { status: 403, headers });
  try {
    assertSameOrigin(request);
    const input = z.object({ fields: z.array(z.enum(settingFields)).min(1).max(4) }).strict().parse(await request.json());
    return NextResponse.json({ success: true, data: await clearAiSettings(user.tenantId, input.fields) }, { headers });
  } catch { return NextResponse.json({ success: false, error: "Unable to clear settings." }, { status: 400, headers }); }
}
