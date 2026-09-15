import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { addFeedbackMessage, runFeedbackNotificationEffects } from "@/lib/feedback-operations";
import { createCommentSchema, type ApiResponse, UserRole } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

export type CommentAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};

export type CommentWithDetails = {
  id: string;
  issueId: string;
  body: string;
  isStaff: boolean;
  createdAt: Date;
  updatedAt: Date;
  votesCount: number;
  hasVoted: boolean;
  user: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
    role: UserRole;
  };
  attachments: CommentAttachment[];
};

// GET /api/issues/[id]/comments - Get comments for an issue
export async function GET(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<CommentWithDetails[]>>> {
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

    // Hidden issue access check: staff and creator can access, others get 404
    if (issue.isHidden) {
      const isStaffUser = user.role === "admin" || user.role === "superadmin" || user.role === "support";
      const isCreator = issue.createdByUserId === user.dbUserId;
      if (!isStaffUser && !isCreator) {
        return NextResponse.json(
          { success: false, error: "Issue not found" },
          { status: 404 }
        );
      }
    }

    // Get comments with vote counts and attachments
    const comments = await db.comment.findMany({
      where: { issueId: id },
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
        _count: {
          select: { votes: true },
        },
        votes: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            storageKey: true,
          },
        },
      },
    });

    const commentsWithDetails: CommentWithDetails[] = comments.map((comment) => ({
      id: comment.id,
      issueId: comment.issueId,
      body: comment.body,
      isStaff: comment.isStaff,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
      votesCount: comment._count.votes,
      hasVoted: comment.votes.length > 0,
      user: comment.user,
      attachments: comment.attachments,
    }));

    return NextResponse.json({ success: true, data: commentsWithDetails });
  } catch (error) {
    console.error("Error fetching comments:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch comments" },
      { status: 500 }
    );
  }
}

// POST /api/issues/[id]/comments - Add a comment
export async function POST(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<CommentWithDetails>>> {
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

    // Verify issue exists, belongs to tenant, and is not locked
    const issue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    // Hidden issue access check: staff and creator can comment, others get 404
    if (issue.isHidden) {
      const isStaffUser = user.role === "admin" || user.role === "superadmin" || user.role === "support";
      const isCreator = issue.createdByUserId === user.dbUserId;
      if (!isStaffUser && !isCreator) {
        return NextResponse.json(
          { success: false, error: "Issue not found" },
          { status: 404 }
        );
      }
    }

    // Check if locked (only staff can comment on locked issues)
    const isStaff = user.role === "support" || user.role === "admin" || user.role === "superadmin";
    if (issue.isLocked && !isStaff) {
      return NextResponse.json(
        { success: false, error: "This issue is locked. Comments are disabled." },
        { status: 403 }
      );
    }

    const created = await addFeedbackMessage({ userId: user.dbUserId, tenantId: user.tenantId, email: user.email, name: user.name, role: user.role }, id, { kind: "public_comment", body: parsed.data.body });
    const comment = await db.comment.findFirstOrThrow({
      where: { id: created.result.id, tenantId: user.tenantId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            role: true,
          },
        },
      },
    });

    await runFeedbackNotificationEffects(created.notificationEffects);

    const commentWithDetails: CommentWithDetails = {
      id: comment.id,
      issueId: comment.issueId,
      body: comment.body,
      isStaff: comment.isStaff,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
      votesCount: 0,
      hasVoted: false,
      user: comment.user,
      attachments: [], // New comments start with no attachments
    };

    return NextResponse.json({ success: true, data: commentWithDetails }, { status: 201 });
  } catch (error) {
    console.error("Error creating comment:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create comment" },
      { status: 500 }
    );
  }
}
