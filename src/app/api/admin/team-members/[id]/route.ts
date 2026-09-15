import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/install-config";
import { updateTeamMemberSchema, type ApiResponse } from "@/types";

type RouteParams = { params: Promise<{ id: string }> };

// PATCH /api/admin/team-members/[id] - Update a team member
export async function PATCH(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ id: string; name: string; isActive: boolean }>>> {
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

    const { id } = await params;
    const body = await request.json();
    const parsed = updateTeamMemberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Verify member exists and belongs to tenant
    const existing = await db.teamMember.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Team member not found" },
        { status: 404 }
      );
    }

    // Check name uniqueness if changing name
    if (parsed.data.name && parsed.data.name !== existing.name) {
      const duplicate = await db.teamMember.findFirst({
        where: { tenantId: user.tenantId, name: parsed.data.name, id: { not: id } },
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, error: "A team member with this name already exists" },
          { status: 409 }
        );
      }
    }

    const member = await db.teamMember.update({
      where: { id },
      data: parsed.data,
      select: {
        id: true,
        name: true,
        isActive: true,
      },
    });

    return NextResponse.json({ success: true, data: member });
  } catch (error) {
    console.error("Error updating team member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update team member" },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/team-members/[id] - Remove a team member (unassigns all issues first)
export async function DELETE(
  _request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<{ id: string }>>> {
  try {
    const user = await getCurrentUser();
    const staffCheck = user && ["admin", "superadmin"].includes(user.role);
    assertSameOrigin(_request);

    if (!user || !staffCheck) {
      return NextResponse.json(
        { success: false, error: "Admin access required" },
        { status: 403 }
      );
    }

    const { id } = await params;

    // Verify member exists and belongs to tenant
    const existing = await db.teamMember.findFirst({
      where: { id, tenantId: user.tenantId },
    });

    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Team member not found" },
        { status: 404 }
      );
    }

    // Unassign all issues from this member first
    await db.issue.updateMany({
      where: { assignedToMemberId: id, tenantId: user.tenantId },
      data: { assignedToMemberId: null },
    });

    // Delete the team member
    await db.teamMember.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    console.error("Error deleting team member:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete team member" },
      { status: 500 }
    );
  }
}
