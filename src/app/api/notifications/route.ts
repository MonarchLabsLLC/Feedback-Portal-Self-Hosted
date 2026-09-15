import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { notificationQuerySchema, markNotificationsReadSchema } from "@/types";

/**
 * GET /api/notifications
 * Returns paginated notifications for the current user
 */
export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const { searchParams } = new URL(req.url);

    const query = notificationQuerySchema.parse({
      limit: searchParams.get("limit") || "20",
      cursor: searchParams.get("cursor") || undefined,
      unreadOnly: searchParams.get("unreadOnly") || "false",
    });

    // Build where clause
    const where = {
      userId: user.id,
      tenantId: user.tenantId,
      ...(query.unreadOnly ? { isRead: false } : {}),
    };

    // Fetch notifications
    const notifications = await db.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: query.limit + 1, // Get one extra to check if there are more
      ...(query.cursor
        ? {
            cursor: { id: query.cursor },
            skip: 1, // Skip the cursor itself
          }
        : {}),
      include: {
        issue: {
          select: {
            id: true,
            title: true,
          },
        },
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    // Check if there are more results
    const hasMore = notifications.length > query.limit;
    if (hasMore) {
      notifications.pop(); // Remove the extra item
    }

    // Get unread count
    const unreadCount = await db.notification.count({
      where: {
        userId: user.id,
        tenantId: user.tenantId,
        isRead: false,
      },
    });

    // Format response
    const formattedNotifications = notifications.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      link: n.link,
      isRead: n.isRead,
      readAt: n.readAt?.toISOString() || null,
      createdAt: n.createdAt.toISOString(),
      issue: n.issue,
      actor: n.actor,
    }));

    return NextResponse.json({
      success: true,
      data: {
        notifications: formattedNotifications,
        unreadCount,
        hasMore,
        nextCursor: hasMore ? notifications[notifications.length - 1]?.id : undefined,
      },
    });
  } catch (error) {
    console.error("Failed to fetch notifications:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notifications" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/notifications
 * Mark notifications as read (single, multiple, or all)
 */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const body = await req.json();

    const input = markNotificationsReadSchema.parse(body);

    if (input.action === "mark_all_read") {
      // Mark all as read
      await db.notification.updateMany({
        where: {
          userId: user.id,
          tenantId: user.tenantId,
          isRead: false,
        },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });

      return NextResponse.json({
        success: true,
        data: { markedCount: "all" },
      });
    }

    // Mark specific notifications as read
    if (input.notificationIds && input.notificationIds.length > 0) {
      await db.notification.updateMany({
        where: {
          id: { in: input.notificationIds },
          userId: user.id, // Ensure user owns these notifications
          tenantId: user.tenantId,
          isRead: false,
        },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });

      return NextResponse.json({
        success: true,
        data: { markedCount: input.notificationIds.length },
      });
    }

    return NextResponse.json(
      { success: false, error: "No notifications specified" },
      { status: 400 }
    );
  } catch (error) {
    console.error("Failed to mark notifications as read:", error);
    return NextResponse.json(
      { success: false, error: "Failed to mark notifications as read" },
      { status: 500 }
    );
  }
}
