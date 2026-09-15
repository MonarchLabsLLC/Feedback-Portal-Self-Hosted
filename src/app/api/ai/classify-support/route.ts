import { NextRequest, NextResponse } from "next/server";
import { generatePortalText } from "@/lib/ai/openrouter";
import { resolveAiConfiguration } from "@/lib/ai/settings";
import { getCurrentUser } from "@/lib/auth";
import type { ApiResponse } from "@/types";
import { z } from "zod";

const classifySchema = z.object({
  title: z.string().min(1).max(20_000),
  body: z.string().min(1),
  type: z.string().optional(),
});

interface ClassifyResponse {
  isSupportIssue: boolean;
  confidence: number;
  reason: string;
}

// POST /api/ai/classify-support - Classify if an issue is a support request
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<ClassifyResponse>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!(await resolveAiConfiguration(user.tenantId)).openrouterKey) {
      return NextResponse.json(
        { success: false, error: "AI service is not configured" },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = classifySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { title, body: issueBody, type } = parsed.data;

    const systemPrompt = `You are a classifier that determines whether a user submission to a software feedback portal is:
1. An INDIVIDUAL SUPPORT REQUEST (the user needs personal help with their specific account, login, billing, setup, or usage issue)
2. PRODUCT FEEDBACK (a bug report, feature request, or general product issue that affects multiple users)

Examples of SUPPORT REQUESTS:
- "I can't log into my account"
- "My payment didn't go through"
- "How do I set up my profile?"
- "I need help connecting my domain"
- "Can someone help me with my campaign?"
- "My account was charged twice"

Examples of PRODUCT FEEDBACK:
- "The search feature doesn't filter by date"
- "Add dark mode support"
- "The dashboard crashes when I click export"
- "Page load times are very slow"
- "The mobile layout is broken on iPhone"

Respond in JSON format:
{
  "isSupportIssue": boolean,
  "confidence": number between 0 and 1,
  "reason": "brief explanation"
}`;

    const userPrompt = `Classify this ${type || "submission"}:

Title: ${title}

Description:
${issueBody}`;

    const { text } = await generatePortalText(user.tenantId, systemPrompt, userPrompt, true);

    let result: ClassifyResponse;
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("No JSON found in response");
      }
      result = JSON.parse(jsonMatch[0]);

      if (typeof result.isSupportIssue !== "boolean" || typeof result.confidence !== "number") {
        throw new Error("Invalid response structure");
      }
    } catch {
      // If classification fails, default to not a support issue
      return NextResponse.json({
        success: true,
        data: { isSupportIssue: false, confidence: 0, reason: "Classification unavailable" },
      });
    }

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {

    // On error, don't block submission
    return NextResponse.json({
      success: true,
      data: { isSupportIssue: false, confidence: 0, reason: "Classification error" },
    });
  }
}
