import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { notificationPreferencesSchema } from "@/types";
import { getOrCreateNotificationPreferences } from "@/lib/notification-service";

/**
 * GET /api/notifications/preferences
 * Get notification preferences for the current user
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Get or create preferences
    const prefs = await getOrCreateNotificationPreferences(user.id, user.tenantId);

    return NextResponse.json({
      success: true,
      data: {
        id: prefs.id,
        inAppEnabled: prefs.inAppEnabled,
        emailEnabled: prefs.emailEnabled,
        statusChanges: prefs.statusChanges,
        newComments: prefs.newComments,
        staffReplies: prefs.staffReplies,
        mentions: prefs.mentions,
      },
    });
  } catch (error) {
    console.error("Failed to fetch notification preferences:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notification preferences" },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/notifications/preferences
 * Update notification preferences for the current user
 */
export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const body = await req.json();

    const input = notificationPreferencesSchema.parse(body);

    // Ensure preferences exist
    await getOrCreateNotificationPreferences(user.id, user.tenantId);

    // Update preferences
    const updated = await db.notificationPreference.update({
      where: { userId: user.id },
      data: {
        ...(input.inAppEnabled !== undefined && { inAppEnabled: input.inAppEnabled }),
        ...(input.emailEnabled !== undefined && { emailEnabled: input.emailEnabled }),
        ...(input.statusChanges !== undefined && { statusChanges: input.statusChanges }),
        ...(input.newComments !== undefined && { newComments: input.newComments }),
        ...(input.staffReplies !== undefined && { staffReplies: input.staffReplies }),
        ...(input.mentions !== undefined && { mentions: input.mentions }),
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        inAppEnabled: updated.inAppEnabled,
        emailEnabled: updated.emailEnabled,
        statusChanges: updated.statusChanges,
        newComments: updated.newComments,
        staffReplies: updated.staffReplies,
        mentions: updated.mentions,
      },
    });
  } catch (error) {
    console.error("Failed to update notification preferences:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update notification preferences" },
      { status: 500 }
    );
  }
}
