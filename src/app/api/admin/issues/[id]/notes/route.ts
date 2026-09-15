import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import type { ApiResponse } from "@/types";
import { addFeedbackMessage } from "@/lib/feedback-operations";

type RouteParams = { params: Promise<{ id: string }> };

const createNoteSchema = z.object({
  body: z.string().min(1, "Note body is required").max(5000),
});

export interface InternalNoteWithUser {
  id: string;
  body: string;
  createdAt: Date;
  updatedAt: Date;
  user: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  };
}

// GET /api/admin/issues/[id]/notes - List all internal notes
export async function GET(
  _request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<InternalNoteWithUser[]>>> {
  try {
    const user = await requireStaff();
    const { id } = await params;

    // Verify issue exists in tenant
    const issue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId },
      select: { id: true },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    const notes = await db.internalNote.findMany({
      where: { issueId: id, tenantId: user.tenantId },
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: notes });
  } catch (error) {
    console.error("Error fetching internal notes:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch notes" },
      { status: 500 }
    );
  }
}

// POST /api/admin/issues/[id]/notes - Create an internal note
export async function POST(
  request: NextRequest,
  { params }: RouteParams
): Promise<NextResponse<ApiResponse<InternalNoteWithUser>>> {
  try {
    const user = await requireStaff();
    const { id } = await params;

    const body = await request.json();
    const parsed = createNoteSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Verify issue exists in tenant
    const issue = await db.issue.findFirst({
      where: { id, tenantId: user.tenantId },
      select: { id: true },
    });

    if (!issue) {
      return NextResponse.json(
        { success: false, error: "Issue not found" },
        { status: 404 }
      );
    }

    const created = await addFeedbackMessage({ userId: user.dbUserId, tenantId: user.tenantId, email: user.email, name: user.name, role: user.role }, id, { kind: "internal_note", body: parsed.data.body });
    const note = await db.internalNote.findFirstOrThrow({
      where: { id: created.result.id, tenantId: user.tenantId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    return NextResponse.json({ success: true, data: note }, { status: 201 });
  } catch (error) {
    console.error("Error creating internal note:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create note" },
      { status: 500 }
    );
  }
}
