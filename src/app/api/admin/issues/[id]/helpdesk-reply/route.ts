import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import {
  FeedbackOperationError,
  StaleFeedbackResourceError,
  addFeedbackMessage,
  runFeedbackNotificationEffects,
} from "@/lib/feedback-operations";

const helpdeskReplySchema = z.object({
  body: z.string().min(1).max(5000),
  sendEmail: z.boolean().default(false),
});
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireStaff();
    const { id } = await params;
    const parsed = helpdeskReplySchema.safeParse(await request.json());
    if (!parsed.success)
      return NextResponse.json(
        {
          success: false,
          error: "Invalid input",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    const message = await addFeedbackMessage(
      {
        userId: user.dbUserId,
        tenantId: user.tenantId,
        email: user.email,
        name: user.name,
        role: user.role,
      },
      id,
      { ...parsed.data, kind: "helpdesk_reply" },
    );
    await runFeedbackNotificationEffects(message.notificationEffects);
    return NextResponse.json(
      {
        success: true,
        data: {
          id: message.result.id,
          body: message.result.body,
          isStaff: true,
          isHelpdeskReply: true,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Error creating helpdesk reply", error);
    const unauthorized =
      error instanceof Error && error.message.startsWith("Unauthorized");
    const message = unauthorized
      ? "Staff access required"
      : error instanceof FeedbackOperationError
        ? error.message
        : "Failed to create helpdesk reply";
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
