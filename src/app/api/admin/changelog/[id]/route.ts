import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { updateChangelogEntrySchema, type ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// PATCH /api/admin/changelog/[id] - Edit a changelog entry
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ id: string }>>> {
  try {
    const user = await getCurrentUser();
    await requireAdmin();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = updateChangelogEntrySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Verify entry exists and belongs to tenant
    const existing = await db.changelogEntry.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Changelog entry not found" },
        { status: 404 }
      );
    }

    const entry = await db.changelogEntry.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json({ success: true, data: { id: entry.id } });
  } catch (error) {
    console.error("Error updating changelog entry:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update changelog entry" },
      { status: 500 }
    );
  }
}
