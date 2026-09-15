import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getPresignedUploadUrl, isStorageConfigured } from "@/lib/storage";
import { assertSameOrigin } from "@/lib/install-config";
import { z } from "zod";
import type { ApiResponse } from "@/types";

const presignedUrlSchema = z.object({
  issueId: z.string().cuid().optional(),
  commentId: z.string().cuid().optional(),
  fileName: z.string().min(1).max(255),
  mimeType: z.string().min(1),
  sizeBytes: z.number().positive().max(10 * 1024 * 1024), // 10MB max
}).strict().refine(data => Boolean(data.issueId) !== Boolean(data.commentId), {
  message: "Either issueId or commentId is required",
});

interface PresignedUrlResponse {
  uploadUrl: string;
  fileKey: string;
  attachmentId: string;
  expiresAt: string;
}

// POST /api/attachments/presigned-url - Get presigned URL for upload
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<PresignedUrlResponse>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Check if storage is configured
    if (!isStorageConfigured()) {
      return NextResponse.json(
        { success: false, error: "File storage is not configured" },
        { status: 503 }
      );
    }

    assertSameOrigin(request);
    const body = await request.json();
    const parsed = presignedUrlSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { issueId, commentId, fileName, mimeType, sizeBytes } = parsed.data;

    // Determine the parent resource (issue or comment)
    let resolvedIssueId: string | null = null;

    if (issueId) {
      // Verify issue exists and belongs to tenant
      const issue = await db.issue.findFirst({
        where: { id: issueId, tenantId: user.tenantId },
      });

      if (!issue) {
        return NextResponse.json(
          { success: false, error: "Issue not found" },
          { status: 404 }
        );
      }
      const staff = ["support", "admin", "superadmin"].includes(user.role);
      if ((issue.isHidden && !staff && issue.createdByUserId !== user.dbUserId) || (issue.isLocked && !staff) || (issue.classification === "helpdesk_ticket" && !staff && issue.createdByUserId !== user.dbUserId)) return NextResponse.json({ success: false, error: "Issue not found" }, { status: 404 });
      resolvedIssueId = issueId;
    } else if (commentId) {
      // Verify comment exists and belongs to tenant (via its issue)
      const comment = await db.comment.findFirst({
        where: { id: commentId, issue: { tenantId: user.tenantId } },
        include: { issue: true },
      });

      if (!comment || comment.issue.tenantId !== user.tenantId) {
        return NextResponse.json(
          { success: false, error: "Comment not found" },
          { status: 404 }
        );
      }
      const staff = ["support", "admin", "superadmin"].includes(user.role);
      if ((!staff && comment.userId !== user.dbUserId) || (comment.issue.isHidden && !staff && comment.issue.createdByUserId !== user.dbUserId) || (comment.issue.isLocked && !staff) || (comment.issue.classification === "helpdesk_ticket" && !staff && comment.issue.createdByUserId !== user.dbUserId)) return NextResponse.json({ success: false, error: "Comment not found" }, { status: 404 });
      resolvedIssueId = comment.issue.id;
    }

    // Get presigned URL - use resolved issue ID for storage path organization
    const { uploadUrl, fileKey, expiresAt } = await getPresignedUploadUrl(
      user.tenantId,
      resolvedIssueId || "general",
      fileName,
      mimeType,
      sizeBytes
    );

    // Create attachment record
    const attachment = await db.attachment.create({
      data: {
        issueId: issueId || null,
        commentId: commentId || null,
        tenantId: user.tenantId,
        uploadedByUserId: user.dbUserId,
        fileName,
        mimeType,
        sizeBytes,
        storageKey: fileKey,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        uploadUrl,
        fileKey,
        attachmentId: attachment.id,
        expiresAt: expiresAt.toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Optional storage is unavailable. Check storage configuration." },
      { status: 500 }
    );
  }
}
