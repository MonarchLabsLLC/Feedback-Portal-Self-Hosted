import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";
import { getFeedbackIssueDetails } from "@/lib/feedback-issue-details";
import { runFeedbackNotificationEffects, updateFeedbackIssue } from "@/lib/feedback-operations";
import { IssueClassification, IssueType, updateIssueStatusSchema } from "@/types";

const adminUpdateSchema = z.object({
  status: updateIssueStatusSchema.shape.status.optional(), type: z.nativeEnum(IssueType).optional(), isHidden: z.boolean().optional(),
  isLocked: z.boolean().optional(), isReviewed: z.boolean().optional(), classification: z.nativeEnum(IssueClassification).optional(), assignedToMemberId: z.string().nullable().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireStaff(); const { id } = await params; const parsed = adminUpdateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
    if (!await db.issue.findFirst({ where: { id, tenantId: user.tenantId }, select: { id: true } })) return NextResponse.json({ success: false, error: "Issue not found" }, { status: 404 });
    if (parsed.data.assignedToMemberId && !await db.teamMember.findFirst({ where: { id: parsed.data.assignedToMemberId, tenantId: user.tenantId, isActive: true }, select: { id: true } })) return NextResponse.json({ success: false, error: "Team member not found" }, { status: 404 });
    const result = await updateFeedbackIssue({ userId: user.dbUserId, tenantId: user.tenantId, email: user.email, name: user.name, role: user.role }, id, parsed.data);
    await runFeedbackNotificationEffects(result.notificationEffects);
    return NextResponse.json({ success: true, data: await getFeedbackIssueDetails(user.tenantId, user.dbUserId, id) });
  } catch (error) {
    console.error("Error updating issue (staff)", error);
    return NextResponse.json({ success: false, error: error instanceof Error && error.message.startsWith("Unauthorized") ? "Staff access required" : "Failed to update issue" }, { status: error instanceof Error && error.message.startsWith("Unauthorized") ? 403 : 500 });
  }
}
