import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { maskedAiSettings } from "@/lib/ai/settings";
import { isEmailConfigured } from "@/lib/email";
import { isStorageConfigured } from "@/lib/storage";
export async function GET() {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const config = await maskedAiSettings(user.tenantId);
    return NextResponse.json({ success: true, data: { text: config.openrouter.configured && config.openrouter.available, transcription: config.openai.configured && config.openai.available, semanticDiscovery: config.openai.configured && config.openai.available, storage: isStorageConfigured(), email: isEmailConfigured() } }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ success: true, data: { text: false, transcription: false, semanticDiscovery: false, storage: isStorageConfigured(), email: isEmailConfigured() } }, { headers: { "Cache-Control": "no-store" } }); }
}
