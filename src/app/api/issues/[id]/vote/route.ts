import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import type { ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// POST /api/issues/[id]/vote - Vote for an issue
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

    // Verify issue exists and belongs to tenant
    const issue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId, isHidden: false },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    // Check if already voted
    const existingVote = await db.issueVote.findUnique({
      where: {
        issueId_userId: {
          issueId: id,
          userId: user.dbUserId,
        },
      },
    });

    if (existingVote) {
      return NextResponse.json(
        { success: false, error: "You have already voted for this issue" },
        { status: 400 }
      );
    }

    // Create vote
    await db.issueVote.create({
      data: {
        issueId: id,
        userId: user.dbUserId,
      },
    });

    // Log event
    await db.issueEvent.create({
      data: {
        issueId: id,
        tenantId: user.tenantId,
        actorUserId: user.dbUserId,
        type: "vote_added",
        payload: {},
      },
    });

    // Get updated count
    const votesCount = await db.issueVote.count({
      where: { issueId: id },
    });

    return NextResponse.json({
      success: true,
      data: { votesCount, hasVoted: true },
    });
  } catch (error) {
    console.error("Error voting for issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to vote for issue" },
      { status: 500 }
    );
  }
}

// DELETE /api/issues/[id]/vote - Remove vote from an issue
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

    // Verify issue exists and belongs to tenant
    const issue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    // Delete vote (will fail silently if doesn't exist)
    await db.issueVote.deleteMany({
      where: {
        issueId: id,
        userId: user.dbUserId,
      },
    });

    // Get updated count
    const votesCount = await db.issueVote.count({
      where: { issueId: id },
    });

    return NextResponse.json({
      success: true,
      data: { votesCount, hasVoted: false },
    });
  } catch (error) {
    console.error("Error removing vote:", error);
    return NextResponse.json(
      { success: false, error: "Failed to remove vote" },
      { status: 500 }
    );
  }
}
