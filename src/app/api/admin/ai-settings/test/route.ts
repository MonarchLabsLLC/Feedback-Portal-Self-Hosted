import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/install-config";
import { testAiConfiguration } from "@/lib/ai/openrouter";
import { z } from "zod";
export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !["admin", "superadmin"].includes(user.role)) return NextResponse.json({ success: false, error: "Administrator access required" }, { status: 403 });
  try {
    assertSameOrigin(request);
    const { provider, purpose } = z.object({ provider: z.enum(["openrouter", "openai"]), purpose: z.enum(["text", "agent"]).default("text") }).strict().parse(await request.json());
    return NextResponse.json({ success: true, data: await testAiConfiguration(user.tenantId, provider, purpose) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ success: false, error: "Configuration test unavailable." }, { status: 400 }); }
}
