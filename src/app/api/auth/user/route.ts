import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
export async function GET() {
  const user = await getCurrentUser();
  return user ? NextResponse.json({ id: user.dbUserId, email: user.email, name: user.name, role: user.role, tenantId: user.tenantId }, { headers: { "Cache-Control": "no-store" } }) :
    NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
