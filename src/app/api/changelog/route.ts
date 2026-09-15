import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  changelogQuerySchema,
  ChangelogCategory,
  type ApiResponse,
  type ChangelogListData,
} from "@/types";

// GET /api/changelog - List published changelog entries
export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<ChangelogListData>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const parsed = changelogQuerySchema.safeParse({
      category: searchParams.get("category") || undefined,
      appId: searchParams.get("appId") || undefined,
      search: searchParams.get("search") || undefined,
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid query parameters", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { category, appId, search, page, limit } = parsed.data;

    // Build where clause
    const where: Record<string, unknown> = {
      tenantId: user.tenantId,
      isPublished: true,
      app: { isActive: true },
    };

    if (category !== "all") {
      where.category = category as ChangelogCategory;
    }

    if (appId) {
      where.appId = appId;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { narrative: { contains: search, mode: "insensitive" } },
      ];
    }

    const [entries, total] = await Promise.all([
      db.changelogEntry.findMany({
        where,
        orderBy: { shippedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          app: {
            select: {
              id: true,
              slug: true,
              displayName: true,
            },
          },
          issue: {
            select: {
              id: true,
              type: true,
              _count: {
                select: {
                  votes: true,
                  comments: true,
                },
              },
            },
          },
        },
      }),
      db.changelogEntry.count({ where }),
    ]);

    const data: ChangelogListData = {
      entries: entries.map((entry) => ({
        id: entry.id,
        issueId: entry.issueId,
        title: entry.title,
        narrative: entry.narrative,
        adminCloseoutNote: entry.adminCloseoutNote,
        category: entry.category,
        shippedAt: entry.shippedAt.toISOString(),
        app: entry.app,
        issue: {
          id: entry.issue.id,
          type: entry.issue.type,
          votesCount: entry.issue._count.votes,
          commentsCount: entry.issue._count.comments,
        },
      })),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Error fetching changelog:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch changelog" },
      { status: 500 }
    );
  }
}
