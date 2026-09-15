import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { updateIssueSchema, type ApiResponse, type IssueWithDetails } from "@/types";
import { runFeedbackNotificationEffects, updateFeedbackIssue } from "@/lib/feedback-operations";

type RouteParams = { params: Promise<{ id: string }> };

// GET /api/issues/[id] - Get a single issue
export async function GET(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<IssueWithDetails>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    const issue = await db.issue.findFirst({
      where: {
        id,
        tenantId: user.tenantId,
      },
      include: {
        app: {
          select: {
            id: true,
            slug: true,
            displayName: true,
            isActive: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            votes: true,
            comments: true,
            watchers: true,
          },
        },
        votes: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        watchers: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        assignedTo: {
          select: {
            id: true,
            name: true,
          },
        },
        attachments: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            sizeBytes: true,
            createdAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    const isStaff = user.role === "admin" || user.role === "superadmin" || user.role === "support";

    if (!issue.app.isActive && !isStaff) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    // Hidden issue access check: staff and creator can see, others get 404
    if (issue.isHidden) {
      const isCreator = issue.createdByUserId === user.dbUserId;
      if (!isStaff && !isCreator) {
        return NextResponse.json(
          { success: false, error: "Issue not found" },
          { status: 404 }
        );
      }
    }

    // Helpdesk ticket access check: only creator and staff can view
    if (issue.classification === "helpdesk_ticket") {
      const isCreator = issue.createdByUserId === user.dbUserId;
      if (!isStaff && !isCreator) {
        return NextResponse.json(
          { success: false, error: "Issue not found" },
          { status: 404 }
        );
      }
    }

    // If this issue was merged into a canonical, redirect info
    if (issue.canonicalIssueId) {
      return NextResponse.json(
        { success: false, error: "This issue has been merged", details: { canonicalIssueId: issue.canonicalIssueId } },
        { status: 301 }
      );
    }

    const issueWithDetails: IssueWithDetails = {
      id: issue.id,
      tenantId: issue.tenantId,
      appId: issue.appId,
      type: issue.type,
      status: issue.status,
      title: issue.title,
      body: issue.body,
      createdByUserId: issue.createdByUserId,
      canonicalIssueId: issue.canonicalIssueId,
      assignedToMemberId: issue.assignedToMemberId,
      classification: issue.classification,
      isHidden: issue.isHidden,
      isLocked: issue.isLocked,
      isReviewed: issue.isReviewed,
      reviewedAt: issue.reviewedAt,
      reviewedByUserId: issue.reviewedByUserId,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
      votesCount: issue._count.votes,
      commentsCount: issue._count.comments,
      watchersCount: issue._count.watchers,
      hasVoted: issue.votes.length > 0,
      isWatching: issue.watchers.length > 0,
      app: issue.app,
      createdBy: issue.createdBy,
      assignedTo: issue.assignedTo,
      attachments: issue.attachments.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      })),
    };

    return NextResponse.json({ success: true, data: issueWithDetails });
  } catch (error) {
    console.error("Error fetching issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch issue" },
      { status: 500 }
    );
  }
}

// PATCH /api/issues/[id] - Update an issue (creator only or admin)
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<IssueWithDetails>>> {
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
    const parsed = updateIssueSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Get the issue to check ownership
    const existingIssue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!existingIssue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    // Only creator or admin can edit
    const isOwner = existingIssue.createdByUserId === user.dbUserId;
    const isAdmin = user.role === "admin" || user.role === "superadmin";

    if (!isOwner && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "You don't have permission to edit this issue" },
        { status: 403 }
      );
    }

    // Check if locked
    if (existingIssue.isLocked && !isAdmin) {
      return NextResponse.json(
        { success: false, error: "This issue is locked and cannot be edited" },
        { status: 403 }
      );
    }

    const result = await updateFeedbackIssue({ userId: user.dbUserId, tenantId: user.tenantId, email: user.email, name: user.name, role: user.role }, id, parsed.data);
    await runFeedbackNotificationEffects(result.notificationEffects);
    const issue = await db.issue.findFirstOrThrow({
      where: { id, tenantId: user.tenantId },
      include: {
        app: {
          select: {
            id: true,
            slug: true,
            displayName: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            votes: true,
            comments: true,
            watchers: true,
          },
        },
        votes: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        watchers: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        assignedTo: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    const issueWithDetails: IssueWithDetails = {
      id: issue.id,
      tenantId: issue.tenantId,
      appId: issue.appId,
      type: issue.type,
      status: issue.status,
      title: issue.title,
      body: issue.body,
      createdByUserId: issue.createdByUserId,
      canonicalIssueId: issue.canonicalIssueId,
      assignedToMemberId: issue.assignedToMemberId,
      classification: issue.classification,
      isHidden: issue.isHidden,
      isLocked: issue.isLocked,
      isReviewed: issue.isReviewed,
      reviewedAt: issue.reviewedAt,
      reviewedByUserId: issue.reviewedByUserId,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
      votesCount: issue._count.votes,
      commentsCount: issue._count.comments,
      watchersCount: issue._count.watchers,
      hasVoted: issue.votes.length > 0,
      isWatching: issue.watchers.length > 0,
      app: issue.app,
      createdBy: issue.createdBy,
      assignedTo: issue.assignedTo,
    };

    return NextResponse.json({ success: true, data: issueWithDetails });
  } catch (error) {
    console.error("Error updating issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update issue" },
      { status: 500 }
    );
  }
}
