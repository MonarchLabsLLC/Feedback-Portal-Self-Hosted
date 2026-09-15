import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";

const createAppSchema = z.object({
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens"),
  displayName: z.string().min(1).max(200),
  description: z.string().optional(),
  sortOrder: z.number().int().optional(),





});

// GET all apps
export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user || !["admin", "superadmin"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 403 }
      );
    }

    const apps = await db.app.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        _count: {
          select: { issues: { where: { tenantId: user.tenantId } } },
        },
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

// POST create new app
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (!user || !["admin", "superadmin"].includes(user.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createAppSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0].message },
        { status: 400 }
      );
    }

    // Check if slug already exists
    const existing = await db.app.findUnique({
      where: { slug: parsed.data.slug },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: "An app with this slug already exists" },
        { status: 400 }
      );
    }

    // Get max sort order if not provided
    let sortOrder = parsed.data.sortOrder;
    if (sortOrder === undefined) {
      const maxOrder = await db.app.aggregate({
        _max: { sortOrder: true },
      });
      sortOrder = (maxOrder._max.sortOrder || 0) + 1;
    }

    const app = await db.app.create({
      data: {
        slug: parsed.data.slug,
        displayName: parsed.data.displayName,
        description: parsed.data.description,
        sortOrder,





      },
    });

    return NextResponse.json({ success: true, data: app }, { status: 201 });
  } catch (error) {
    console.error("Error creating app:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create app" },
      { status: 500 }
    );
  }
}
