import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import type { ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/comments/[id]/vote - Upvote a comment
export async function POST(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ votesCount: number; hasVoted: boolean }>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Verify comment exists and belongs to tenant
    const comment = await db.comment.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!comment) {
      return NextResponse.json(
        { success: false, error: "Comment not found" },
        { status: 404 }
      );
    }

    // Check if already voted
    const existingVote = await db.commentVote.findUnique({
      where: {
        commentId_userId: {
          commentId: id,
          userId: user.dbUserId,
        },
      },
    });

    if (existingVote) {
      return NextResponse.json(
        { success: false, error: "You have already upvoted this comment" },
        { status: 400 }
      );
    }

    // Create vote
    await db.commentVote.create({
      data: {
        commentId: id,
        userId: user.dbUserId,
      },
    });

    // Get updated count
    const votesCount = await db.commentVote.count({
      where: { commentId: id },
    });

    return NextResponse.json({
      success: true,
      data: { votesCount, hasVoted: true },
    });
  } catch (error) {
    console.error("Error upvoting comment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to upvote comment" },
      { status: 500 }
    );
  }
}

// DELETE /api/comments/[id]/vote - Remove upvote from a comment
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ votesCount: number; hasVoted: boolean }>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Verify comment exists and belongs to tenant
    const comment = await db.comment.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!comment) {
      return NextResponse.json(
        { success: false, error: "Comment not found" },
        { status: 404 }
      );
    }

    // Delete vote
    await db.commentVote.deleteMany({
      where: {
        commentId: id,
        userId: user.dbUserId,
      },
    });

    // Get updated count
    const votesCount = await db.commentVote.count({
      where: { commentId: id },
    });

    return NextResponse.json({
      success: true,
      data: { votesCount, hasVoted: false },
    });
  } catch (error) {
    console.error("Error removing comment upvote:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove upvote" },
      { status: 500 }
    );
  }
}
