import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { watcherPreferencesSchema } from "@/types";
import { getOrCreateNotificationPreferences } from "@/lib/notification-service";
import type { ApiResponse, WatcherWithPreferences } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// Response type for watch endpoints
type WatchResponse = {
  watchersCount: number;
  isWatching: boolean;
  preferences?: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
  };
};

// GET /api/issues/[id]/watch - Get watch status and preferences
export async function GET(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<WatchResponse>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Get watcher record if exists
    const watcher = await db.watcher.findUnique({
      where: {
        issueId_userId: {
          issueId: id,
          userId: user.dbUserId,
        },
      },
    });

    // Get watcher count
    const watchersCount = await db.watcher.count({
      where: { issueId: id },
    });

    if (!watcher) {
      return NextResponse.json({
        success: true,
        data: {
          watchersCount,
          isWatching: false,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        watchersCount,
        isWatching: true,
        preferences: {
          inAppEnabled: watcher.inAppEnabled,
          emailEnabled: watcher.emailEnabled,
        },
      },
    });
  } catch (error) {
    console.error("Error getting watch status:", error);
    return NextResponse.json(
      { success: false, error: "Failed to get watch status" },
      { status: 500 }
    );
  }
}

// POST /api/issues/[id]/watch - Follow an issue (with optional channel preferences)
export async function POST(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<WatchResponse>>> {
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

    // Parse optional channel preferences from body
    let channelPrefs: { inAppEnabled?: boolean; emailEnabled?: boolean } = {};
    try {
      const body = await request.json();
      const parsed = watcherPreferencesSchema.parse(body);
      if (parsed.inAppEnabled !== undefined) channelPrefs.inAppEnabled = parsed.inAppEnabled;
      if (parsed.emailEnabled !== undefined) channelPrefs.emailEnabled = parsed.emailEnabled;
    } catch {
      // Body is optional, use defaults from global preferences if no body
      const globalPrefs = await getOrCreateNotificationPreferences(user.dbUserId, user.tenantId);
      channelPrefs = {
        inAppEnabled: globalPrefs.inAppEnabled,
        emailEnabled: globalPrefs.emailEnabled,
      };
    }

    // Check if already watching
    const existingWatch = await db.watcher.findUnique({
      where: {
        issueId_userId: {
          issueId: id,
          userId: user.dbUserId,
        },
      },
    });

    if (existingWatch) {
      // Update existing watcher preferences
      const updated = await db.watcher.update({
        where: {
          issueId_userId: {
            issueId: id,
            userId: user.dbUserId,
          },
        },
        data: channelPrefs,
      });

      const watchersCount = await db.watcher.count({
        where: { issueId: id },
      });

      return NextResponse.json({
        success: true,
        data: {
          watchersCount,
          isWatching: true,
          preferences: {
            inAppEnabled: updated.inAppEnabled,
            emailEnabled: updated.emailEnabled,
          },
        },
      });
    }

    // Create watcher with preferences
    const watcher = await db.watcher.create({
      data: {
        issueId: id,
        userId: user.dbUserId,
        ...channelPrefs,
      },
    });

    // Get updated count
    const watchersCount = await db.watcher.count({
      where: { issueId: id },
    });

    return NextResponse.json({
      success: true,
      data: {
        watchersCount,
        isWatching: true,
        preferences: {
          inAppEnabled: watcher.inAppEnabled,
          emailEnabled: watcher.emailEnabled,
        },
      },
    });
  } catch (error) {
    console.error("Error following issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to follow issue" },
      { status: 500 }
    );
  }
}

// PATCH /api/issues/[id]/watch - Update watch preferences
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<WatchResponse>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id } = await params;

    // Check if watching
    const existingWatch = await db.watcher.findUnique({
      where: {
        issueId_userId: {
          issueId: id,
          userId: user.dbUserId,
        },
      },
    });

    if (!existingWatch) {
      return NextResponse.json(
        { success: false, error: "You are not following this issue" },
        { status: 400 }
      );
    }

    // Parse channel preferences
    const body = await request.json();
    const input = watcherPreferencesSchema.parse(body);

    // Update watcher preferences
    const updated = await db.watcher.update({
      where: {
        issueId_userId: {
          issueId: id,
          userId: user.dbUserId,
        },
      },
      data: {
        ...(input.inAppEnabled !== undefined && { inAppEnabled: input.inAppEnabled }),
        ...(input.emailEnabled !== undefined && { emailEnabled: input.emailEnabled }),
      },
    });

    const watchersCount = await db.watcher.count({
      where: { issueId: id },
    });

    return NextResponse.json({
      success: true,
      data: {
        watchersCount,
        isWatching: true,
        preferences: {
          inAppEnabled: updated.inAppEnabled,
          emailEnabled: updated.emailEnabled,
        },
      },
    });
  } catch (error) {
    console.error("Error updating watch preferences:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update watch preferences" },
      { status: 500 }
    );
  }
}

// DELETE /api/issues/[id]/watch - Unfollow an issue
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<WatchResponse>>> {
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

    // Delete watcher
    await db.watcher.deleteMany({
      where: {
        issueId: id,
        userId: user.dbUserId,
      },
    });

    // Get updated count
    const watchersCount = await db.watcher.count({
      where: { issueId: id },
    });

    return NextResponse.json({
      success: true,
      data: { watchersCount, isWatching: false },
    });
  } catch (error) {
    console.error("Error unfollowing issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to unfollow issue" },
      { status: 500 }
    );
  }
}
