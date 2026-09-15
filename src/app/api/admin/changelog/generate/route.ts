import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { generateChangelogNarrative } from "@/lib/ai/changelog-narrative";
import { generateChangelogSchema, type ApiResponse } from "@/types";

// POST /api/admin/changelog/generate - Generate or regenerate a changelog entry
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<{ id: string; narrative: string }>>> {
  try {
    const user = await getCurrentUser();
    await requireAdmin();

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = generateChangelogSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { issueId } = parsed.data;

    // Verify issue exists, belongs to tenant, and is shipped
    const issue = await db.issue.findFirst({
      where: { id: issueId, tenantId: user.tenantId },
      select: { id: true, title: true, appId: true, status: true },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    if (issue.status !== "shipped") {
      return NextResponse.json(
        { success: false, error: "Issue must be in shipped status" },
        { status: 400 }
      );
    }

    const { narrative, adminCloseoutNote, category, modelUsed } = await generateChangelogNarrative(
      issueId,
      user.tenantId
    );

    // Upsert the changelog entry
    const entry = await db.changelogEntry.upsert({
      where: { issueId },
      update: {
        narrative,
        adminCloseoutNote,
        category,
        modelUsed,
        title: issue.title,
      },
      create: {
        tenantId: user.tenantId,
        issueId,
        title: issue.title,
        narrative,
        adminCloseoutNote,
        category,
        appId: issue.appId,
        shippedAt: new Date(),
        modelUsed,
      },
    });

    return NextResponse.json({
      success: true,
      data: { id: entry.id, narrative: entry.narrative },
    });
  } catch (error) {
    console.error("Error generating changelog entry:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate changelog entry" },
      { status: 500 }
    );
  }
}
