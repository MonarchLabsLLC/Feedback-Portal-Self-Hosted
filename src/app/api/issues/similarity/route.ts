import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { similarityQuerySchema, type ApiResponse, type SimilarIssue } from "@/types";
import { IssueStatus } from "@/generated/prisma/client";

// POST /api/issues/similarity - Find similar issues for duplicate detection
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<{ highlySimilar: SimilarIssue[]; possiblyRelated: SimilarIssue[] }>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const parsed = similarityQuerySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { title, body: searchBody, appId, includeRecentlyClosed, closedWithinHours } = parsed.data;

    // Calculate cutoff time for recently closed issues
    const closedCutoff = new Date();
    closedCutoff.setHours(closedCutoff.getHours() - (closedWithinHours || 48));

    // Build base where clause
    // If includeRecentlyClosed is true, include issues that are either:
    // - Not closed (open, triaged, in_progress, etc.)
    // - Closed within the specified time window
    // "shipped" and "wont_fix" are the terminal/closed statuses
    const closedStatuses: IssueStatus[] = [IssueStatus.shipped, IssueStatus.wont_fix];

    const baseWhere = {
      tenantId: user.tenantId,
      isHidden: false,
      canonicalIssueId: null,
      app: { isActive: true },
      ...(appId && { appId }),
      ...(includeRecentlyClosed
        ? {
            OR: [
              { status: { notIn: closedStatuses } },
              {
                status: { in: closedStatuses },
                updatedAt: { gte: closedCutoff },
              },
            ],
          }
        : { status: { notIn: closedStatuses } }),
    };

    // Extract keywords from both title and body for broader matching
    const allSearchText = searchBody ? `${title} ${searchBody}` : title;
    const searchWords = allSearchText.split(/\s+/)
      .filter(word => word.length > 3)
      .slice(0, 8);

    // Search for issues with similar titles AND bodies (lexical)
    const lexicalMatches = await db.issue.findMany({
      where: {
        ...baseWhere,
        OR: [
          // Full title substring match against titles
          { title: { contains: title, mode: "insensitive" } },
          // Individual keyword matches against titles
          ...searchWords.slice(0, 5).map(word => ({
            title: { contains: word, mode: "insensitive" as const },
          })),
          // Individual keyword matches against bodies
          ...searchWords.slice(0, 5).map(word => ({
            body: { contains: word, mode: "insensitive" as const },
          })),
          // Full title substring match against bodies
          ...(title.length > 10 ? [{ body: { contains: title, mode: "insensitive" as const } }] : []),
        ],
      },
      take: 20,
      orderBy: { createdAt: "desc" },
      include: {
        app: {
          select: { slug: true, displayName: true },
        },
        _count: {
          select: { votes: true },
        },
      },
    });

    // Calculate similarity scores using combined title + body text
    const scoredIssues: SimilarIssue[] = lexicalMatches.map((issue) => {
      // Words from the search input (title + body combined)
      const inputText = searchBody ? `${title} ${searchBody}` : title;
      const inputWords = new Set(inputText.toLowerCase().split(/\s+/).filter(w => w.length > 2));

      // Words from the matched issue (title + body combined)
      const issueText = `${issue.title} ${issue.body || ""}`;
      const issueWords = new Set(issueText.toLowerCase().split(/\s+/).filter(w => w.length > 2));

      // Jaccard similarity on combined text
      const intersection = new Set([...inputWords].filter(x => issueWords.has(x)));
      const union = new Set([...inputWords, ...issueWords]);
      const combinedSimilarity = union.size > 0 ? intersection.size / union.size : 0;

      // Title-specific similarity for boosting exact title matches
      const titleInputWords = new Set(title.toLowerCase().split(/\s+/).filter(w => w.length > 2));
      const issueTitleWords = new Set(issue.title.toLowerCase().split(/\s+/).filter(w => w.length > 2));
      const titleIntersection = new Set([...titleInputWords].filter(x => issueTitleWords.has(x)));
      const titleUnion = new Set([...titleInputWords, ...issueTitleWords]);
      const titleSimilarity = titleUnion.size > 0 ? titleIntersection.size / titleUnion.size : 0;

      // Weighted score: title matches count more, boost overall
      const similarity = Math.min((titleSimilarity * 0.6 + combinedSimilarity * 0.4) * 1.5, 1);

      return {
        id: issue.id,
        title: issue.title,
        type: issue.type,
        status: issue.status,
        votesCount: issue._count.votes,
        similarity,
        matchType: "lexical" as const,
        app: issue.app,
      };
    });

    // Sort by similarity
    scoredIssues.sort((a, b) => b.similarity - a.similarity);

    // Split into highly similar (>= 0.75) and possibly related (0.3-0.75)
    const highlySimilar = scoredIssues.filter(issue => issue.similarity >= 0.75).slice(0, 5);
    const possiblyRelated = scoredIssues
      .filter(issue => issue.similarity >= 0.3 && issue.similarity < 0.75)
      .slice(0, 10);

    return NextResponse.json({
      success: true,
      data: { highlySimilar, possiblyRelated },
    });
  } catch (error) {
    console.error("Error finding similar issues:", error);
    return NextResponse.json(
      { success: false, error: "Failed to find similar issues" },
      { status: 500 }
    );
  }
}
