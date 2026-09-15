import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import type { ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

const updateNoteSchema = z.object({
  body: z.string().min(1, "Note body is required").max(5000),
});

// PATCH /api/admin/notes/[id] - Edit an internal note
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ id: string; body: string; updatedAt: Date }>>> {
  try {
    const user = await requireStaff();
    const { id } = await params;

    const body = await request.json();
    const parsed = updateNoteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Fetch the note with tenant scoping
    const note = await db.internalNote.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!note) {
      return NextResponse.json(
        { success: false, error: "Note not found" },
        { status: 404 }
      );
    }

    // Only the note author can edit
    if (note.userId !== user.dbUserId) {
      return NextResponse.json(
        { success: false, error: "You can only edit your own notes" },
        { status: 403 }
      );
    }

    const updated = await db.internalNote.update({
      where: { id },
      data: { body: parsed.data.body },
    });

    return NextResponse.json({
      success: true,
      data: { id: updated.id, body: updated.body, updatedAt: updated.updatedAt },
    });
  } catch (error) {
    console.error("Error updating internal note:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update note" },
      { status: 500 }
    );
  }
}
