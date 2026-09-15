import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import {
  FeedbackOperationError,
  StaleFeedbackResourceError,
  mergeFeedbackIssues,
  runFeedbackNotificationEffects,
} from "@/lib/feedback-operations";
import { mergeIssuesSchema } from "@/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const parsed = mergeIssuesSchema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          success: false,
          error: "Invalid input",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    const merged = await mergeFeedbackIssues(
      {
        userId: user.dbUserId,
        tenantId: user.tenantId,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      id,
      parsed.data.duplicateIssueId,
    );
    await runFeedbackNotificationEffects(merged.notificationEffects);
    return NextResponse.json({
      success: true,
      data: { ...merged.result, mergedIssueId: merged.result.duplicateIssueId },
    });
  } catch (error) {
    console.error("Error merging issues", error);
    const unauthorized =
      error instanceof Error && error.message.startsWith("Unauthorized");
    const message = unauthorized
      ? "Staff access required"
      : error instanceof FeedbackOperationError
        ? error.message
        : "Failed to merge issues";
    return NextResponse.json(
      { success: false, error: message },
      {
        status: unauthorized
          ? 403
          : error instanceof StaleFeedbackResourceError
            ? 409
            : error instanceof FeedbackOperationError
              ? message.includes("not found")
                ? 404
                : 400
              : 500,
      },
    );
  }
}
