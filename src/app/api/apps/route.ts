import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import type { ApiResponse } from "@/types";

export type AppListItem = {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  iconUrl: string | null;
};

export async function GET(request: NextRequest): Promise<NextResponse<ApiResponse<AppListItem[]>>> {
  try {
    // Require authentication
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const apps = await db.app.findMany({
      where: {
        isActive: true,
      },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        displayName: true,
        description: true,
        iconUrl: true,
      },
    });

    return NextResponse.json({ success: true, data: apps });
  } catch (error) {
    console.error("Error fetching apps:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch apps" },
      { status: 500 }
    );
  }
}
