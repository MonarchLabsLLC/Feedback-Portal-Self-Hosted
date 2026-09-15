import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/install-config";
import { createTeamMemberSchema, type ApiResponse } from "@/types";

// GET /api/admin/team-members - List all team members
export async function GET(): Promise<NextResponse<ApiResponse<{ members: Array<{ id: string; name: string; isActive: boolean; createdAt: Date }> }>>> {
  try {
    const user = await getCurrentUser();
    const staffCheck = user && ["support", "admin", "superadmin"].includes(user.role);

    if (!user || !staffCheck) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 }
      );
    }

    const members = await db.teamMember.findMany({
      where: { tenantId: user.tenantId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, data: { members } });
  } catch (error) {
    console.error("Error fetching team members:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch team members" },
      { status: 500 }
    );
  }
}

// POST /api/admin/team-members - Create a new team member
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<{ id: string; name: string; isActive: boolean; createdAt: Date }>>> {
  try {
    const user = await getCurrentUser();
    const staffCheck = user && ["admin", "superadmin"].includes(user.role);
    assertSameOrigin(request);

    if (!user || !staffCheck) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = createTeamMemberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Check for duplicate name
    const existing = await db.teamMember.findFirst({
      where: { tenantId: user.tenantId, name: parsed.data.name },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: "A team member with this name already exists" },
        { status: 409 }
      );
    }

    const member = await db.teamMember.create({
      data: {
        tenantId: user.tenantId,
        name: parsed.data.name,
      },
      select: {
        id: true,
        name: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, data: member }, { status: 201 });
  } catch (error) {
    console.error("Error creating team member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create team member" },
      { status: 500 }
    );
  }
}
