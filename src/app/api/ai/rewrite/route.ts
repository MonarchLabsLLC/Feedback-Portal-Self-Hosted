import { NextRequest, NextResponse } from "next/server";
import { generatePortalText } from "@/lib/ai/openrouter";
import { resolveAiConfiguration } from "@/lib/ai/settings";
import { getCurrentUser } from "@/lib/auth";
import { rewriteIssueSchema, type ApiResponse } from "@/types";

interface RewriteResponse {
  title: string;
  body: string;
  suggestions: string[];
}

// POST /api/ai/rewrite - Rewrite an issue for clarity
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse<RewriteResponse>>> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Check if OpenAI API key is configured
    if (!(await resolveAiConfiguration(user.tenantId)).openrouterKey) {
      return NextResponse.json(
        { success: false, error: "AI service is not configured" },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = rewriteIssueSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { title, body: issueBody, type, appSlug } = parsed.data;

    const systemPrompt = `You are an expert technical writer helping users improve their bug reports and feature requests for a software feedback portal.

Your task is to rewrite user-submitted issues to be clearer, more actionable, and easier for developers to understand.

Guidelines:
- Preserve the original meaning and intent
- Make the title concise but descriptive (max 100 chars)
- Structure the body with clear sections when appropriate (Problem, Steps to Reproduce, Expected Behavior, etc.)
- Remove unnecessary filler words and be direct
- Fix grammar and spelling
- If it's a feature request, focus on the problem being solved, not just the solution
- Keep technical accuracy - don't change technical details you're unsure about
- Use professional but friendly tone

Respond in JSON format with this structure:
{
  "title": "improved title",
  "body": "improved body text with proper formatting",
  "suggestions": ["optional suggestion 1", "optional suggestion 2"]
}

The suggestions array should contain 0-3 brief suggestions for additional information the user might want to add.`;

    const userPrompt = `Please improve this ${type || "issue"} report${appSlug ? ` for the app "${appSlug}"` : ""}:

Title: ${title}

Description:
${issueBody}`;

    const { text } = await generatePortalText(user.tenantId, systemPrompt, userPrompt, true);

    // Parse the JSON response
    let result: RewriteResponse;
    try {
      // Extract JSON from the response (in case there's extra text)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error("No JSON found in response");
      }
      result = JSON.parse(jsonMatch[0]);

      // Validate the response structure
      if (!result.title || !result.body) {
        throw new Error("Invalid response structure");
      }

      // Ensure suggestions is an array
      if (!Array.isArray(result.suggestions)) {
        result.suggestions = [];
      }
    } catch {

      return NextResponse.json(
        { success: false, error: "Failed to process AI response" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {

    const message = "Optional AI is unavailable. Continue manually or check provider setup.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
