import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  createIssueSchema,
  issueQuerySchema,
  type ApiResponse,
  type IssueWithDetails,
  IssueStatus,
} from "@/types";
import { createFeedbackIssue, runFeedbackNotificationEffects } from "@/lib/feedback-operations";

// GET /api/issues - List issues with filters
export async function GET(
  request: NextRequest
): Promise<NextResponse<ApiResponse<{ issues: IssueWithDetails[]; total: number; page: number; totalPages: number }>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Parse query params
    const searchParams = request.nextUrl.searchParams;
    const query = issueQuerySchema.safeParse({
      search: searchParams.get("search") || undefined,
      appId: searchParams.get("appId") || undefined,
      type: searchParams.get("type") || undefined,
      status: searchParams.get("status") || undefined,
      excludeStatus: searchParams.get("excludeStatus") || undefined,
      assignedTo: searchParams.get("assignedTo") || undefined,
      myTickets: searchParams.get("myTickets") || undefined,
      sort: searchParams.get("sort") || "upvotes",
      page: searchParams.get("page") || 1,
      limit: searchParams.get("limit") || 20,
    });

    if (!query.success) {
      return NextResponse.json(
        { success: false, error: "Invalid query parameters", details: query.error.flatten() },
        { status: 400 }
      );
    }

    const { search, appId, type, status, excludeStatus, assignedTo, myTickets, sort, page, limit } = query.data;
    const skip = (page - 1) * limit;

    // Parse multi-status support (comma-separated)
    const validStatuses = Object.values(IssueStatus);
    const statusArray = status
      ? status.split(",").filter((s) => validStatuses.includes(s as IssueStatus))
      : [];
    const excludeStatusArray = excludeStatus
      ? excludeStatus.split(",").filter((s) => validStatuses.includes(s as IssueStatus))
      : [];

    // Parse additional filter params
    const classificationParam = searchParams.get("classification") || undefined;
    const reviewedParam = searchParams.get("reviewed"); // "true", "false", or null
    const dateFromParam = searchParams.get("dateFrom");
    const dateToParam = searchParams.get("dateTo");
    const dateFieldParam = searchParams.get("dateField") === "modified" ? "updatedAt" : "createdAt";

    // Build where clause with tenant scoping
    const isStaff = user.role === "admin" || user.role === "superadmin" || user.role === "support";

    // Role-aware visibility for hidden issues:
    // - Staff sees all issues regardless of isHidden
    // - Regular users see non-hidden issues + their own hidden issues
    const hiddenFilter = isStaff
      ? {}
      : { OR: [{ isHidden: false }, { isHidden: true, createdByUserId: user.dbUserId }] };

    // Classification filter:
    // - Staff with explicit classification filter: show only that classification
    // - Staff without filter: show all classifications
    // - Regular users: show public_ticket + their own helpdesk_ticket
    let classificationFilter: Record<string, unknown> = {};
    if (classificationParam) {
      classificationFilter = { classification: classificationParam };
    } else if (!isStaff) {
      classificationFilter = {
        OR: [
          { classification: "public_ticket" },
          { classification: "helpdesk_ticket", createdByUserId: user.dbUserId },
        ],
      };
    }

    const baseConditions: Record<string, unknown>[] = [
      { tenantId: user.tenantId },
      { canonicalIssueId: null },
      ...(!isStaff ? [{ app: { isActive: true } }] : []),
      ...(Object.keys(hiddenFilter).length > 0 ? [hiddenFilter] : []),
      ...(Object.keys(classificationFilter).length > 0 ? [classificationFilter] : []),
      ...(appId ? [{ appId }] : []),
      ...(type ? [{ type }] : []),
      ...(statusArray.length === 1
        ? [{ status: statusArray[0] }]
        : statusArray.length > 1
          ? [{ status: { in: statusArray } }]
          : []),
      ...(excludeStatusArray.length > 0
        ? [{ status: { notIn: excludeStatusArray } }]
        : []),
      ...(search
        ? [
            {
              OR: [
                { title: { contains: search, mode: "insensitive" as const } },
                { body: { contains: search, mode: "insensitive" as const } },
              ],
            },
          ]
        : []),
      ...(assignedTo === "unassigned"
        ? [{ assignedToMemberId: null }]
        : assignedTo
          ? [{ assignedToMemberId: assignedTo }]
          : []),
      ...(myTickets ? [{ createdByUserId: user.dbUserId }] : []),
      ...(reviewedParam === "true" ? [{ isReviewed: true }] : []),
      ...(reviewedParam === "false" ? [{ isReviewed: false }] : []),
      ...(dateFromParam ? [{ [dateFieldParam]: { gte: new Date(dateFromParam) } }] : []),
      ...(dateToParam ? [{ [dateFieldParam]: { lte: new Date(dateToParam + "T23:59:59.999Z") } }] : []),
    ];

    const where = { AND: baseConditions };

    // Determine sort order
    let orderBy: Record<string, string | Record<string, string>>[] = [];
    switch (sort) {
      case "new":
        orderBy = [{ createdAt: "desc" }];
        break;
      case "upvotes":
        orderBy = [{ votes: { _count: "desc" } }];
        break;
      case "app-asc":
        orderBy = [{ app: { displayName: "asc" } }, { createdAt: "desc" }];
        break;
      case "app-desc":
        orderBy = [{ app: { displayName: "desc" } }, { createdAt: "desc" }];
        break;
      case "hot":
      default:
        // Hot = combination of votes and recency (simplified: recent + votes)
        orderBy = [{ createdAt: "desc" }];
        break;
    }

    // Get total count
    const total = await db.issue.count({ where });

    // Get issues with relations
    const issues = await db.issue.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        app: {
          select: {
            id: true,
            slug: true,
            displayName: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            votes: true,
            comments: true,
            watchers: true,
          },
        },
        votes: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        watchers: {
          where: { userId: user.dbUserId },
          select: { userId: true },
        },
        assignedTo: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    // Transform to IssueWithDetails
    const issuesWithDetails: IssueWithDetails[] = issues.map((issue) => ({
      id: issue.id,
      tenantId: issue.tenantId,
      appId: issue.appId,
      type: issue.type,
      status: issue.status,
      title: issue.title,
      body: issue.body,
      createdByUserId: issue.createdByUserId,
      canonicalIssueId: issue.canonicalIssueId,
      assignedToMemberId: issue.assignedToMemberId,
      classification: issue.classification,
      isHidden: issue.isHidden,
      isLocked: issue.isLocked,
      isReviewed: issue.isReviewed,
      reviewedAt: issue.reviewedAt,
      reviewedByUserId: issue.reviewedByUserId,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
      votesCount: issue._count.votes,
      commentsCount: issue._count.comments,
      watchersCount: issue._count.watchers,
      hasVoted: issue.votes.length > 0,
      isWatching: issue.watchers.length > 0,
      app: issue.app,
      createdBy: issue.createdBy,
      assignedTo: issue.assignedTo,
    }));

    return NextResponse.json({
      success: true,
      data: {
        issues: issuesWithDetails,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching issues:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch issues" },
      { status: 500 }
    );
  }
}

// POST /api/issues - Create a new issue
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<IssueWithDetails>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = createIssueSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { appId, type, title, body: issueBody } = parsed.data;

    // Verify app exists
    const app = await db.app.findFirst({
      where: { id: appId, isActive: true },
      select: { id: true, slug: true, displayName: true },
    });

    if (!app) {
      return NextResponse.json(
        { success: false, error: "App not found" },
        { status: 404 }
      );
    }

    const { issue, notificationEffects } = await createFeedbackIssue(
      { userId: user.dbUserId, tenantId: user.tenantId, email: user.email, name: user.name, role: user.role },
      { appId, type, title, body: issueBody },
    );
    await runFeedbackNotificationEffects(notificationEffects);

    const issueWithDetails: IssueWithDetails = {
      ...issue,
      assignedToMemberId: null,
      assignedTo: null,
      votesCount: 0,
      commentsCount: 0,
      watchersCount: 1,
      hasVoted: false,
      isWatching: true,
    };

    return NextResponse.json({ success: true, data: issueWithDetails }, { status: 201 });
  } catch (error) {
    console.error("Error creating issue:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create issue" },
      { status: 500 }
    );
  }
}
