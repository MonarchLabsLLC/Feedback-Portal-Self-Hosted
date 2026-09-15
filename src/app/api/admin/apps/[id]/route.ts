import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

type RouteParams = { params: Promise<{ id: string }> };

const updateAppSchema = z.object({
  displayName: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),




});

// GET single app
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user || !["admin", "superadmin"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 403 }
      );
    }

    const app = await db.app.findUnique({
      where: { id },
      include: {
        _count: {
          select: { issues: { where: { tenantId: user.tenantId } } },
        },
      },
    });

    if (!app) {
      return NextResponse.json(
        { success: false, error: "App not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: app });
  } catch (error) {
    console.error("Error fetching app:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch app" },
      { status: 500 }
    );
  }
}

// PATCH update app
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user || !["admin", "superadmin"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 403 }
      );
    }

    const existingApp = await db.app.findUnique({
      where: { id },
    });

    if (!existingApp) {
      return NextResponse.json(
        { success: false, error: "App not found" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const parsed = updateAppSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    const app = await db.app.update({
      where: { id },
      data: {
        ...parsed.data,


      },
    });

    return NextResponse.json({ success: true, data: app });
  } catch (error) {
    console.error("Error updating app:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update app" },
      { status: 500 }
    );
  }
}

// DELETE app (soft delete by setting isActive = false)
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();

    if (!user || !["admin", "superadmin"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 403 }
      );
    }

    const existingApp = await db.app.findUnique({
      where: { id },
      include: {
        _count: { select: { issues: true } },
      },
    });

    if (!existingApp) {
      return NextResponse.json(
        { success: false, error: "App not found" },
        { status: 404 }
      );
    }

    // If app has issues, soft delete (deactivate)
    if (existingApp._count.issues > 0) {
      const app = await db.app.update({
        where: { id },
        data: { isActive: false },
      });
      return NextResponse.json({
        success: true,
        data: app,
        message: "App deactivated (has existing issues)",
      });
    }

    // If no issues, hard delete
    await db.app.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, data: null });
  } catch (error) {
    console.error("Error deleting app:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete app" },
      { status: 500 }
    );
  }
}
