import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { createCommentSchema, type ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// PATCH /api/comments/[id] - Edit a comment
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ id: string; body: string; updatedAt: Date }>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = createCommentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Fetch the comment with tenant scoping
    const comment = await db.comment.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!comment) {
      return NextResponse.json(
        { success: false, error: "Comment not found" },
        { status: 404 }
      );
    }

    // Permission check: own comment OR staff can edit their own
    const isStaff = user.role === "support" || user.role === "admin" || user.role === "superadmin";
    const isOwner = comment.userId === user.dbUserId;

    if (!isOwner) {
      return NextResponse.json(
        { success: false, error: "You can only edit your own comments" },
        { status: 403 }
      );
    }

    // Update the comment
    const updated = await db.comment.update({
      where: { id },
      data: { body: parsed.data.body },
    });

    return NextResponse.json({
      success: true,
      data: { id: updated.id, body: updated.body, updatedAt: updated.updatedAt },
    });
  } catch (error) {
    console.error("Error updating comment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update comment" },
      { status: 500 }
    );
  }
}
