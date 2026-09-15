import { generatePortalText } from "./openrouter";
import { resolveAiConfiguration } from "./settings";
import { db } from "@/lib/db";
import { ChangelogCategory } from "@/generated/prisma/client";



const FEATURE_NARRATIVE_PROMPT = `You write concise, user-facing changelog entries for new capabilities that were shipped in a product.

RULES:
- NEVER use these words or phrases: "feature", "advantage", "benefit", "promised land", "exciting", "thrilled", "happy to announce", "we're pleased", "delighted"
- Write in present tense, active voice
- First sentence: What was built — be factual, specific, and grounded in what the product now does
- Second sentence: What this means for users in practice — how their workflow or experience changes
- Third sentence (optional): The deeper implication — what this really unlocks for them going forward, without literally using the phrase "what this really means is"
- Keep it to 2-3 sentences total, max 150 words
- Be specific about what changed, not vague
- Write as if explaining to a smart colleague who uses the product daily
- Use the app name naturally if relevant
- Do NOT use markdown formatting, bullet points, or headers — just plain prose

OUTPUT: Just the narrative text, nothing else.`;

const BUG_NARRATIVE_PROMPT = `You write concise, user-facing changelog entries for bug fixes and resolved issues.

RULES:
- Be straightforward and factual
- First sentence: What was broken or not working correctly
- Second sentence: What was fixed and how it works now
- If admin notes are provided, treat them as the primary source of truth for the root cause and resolution — they contain what the team actually found and fixed
- Keep it to 1-2 sentences, max 80 words
- No fluff, no celebration, no apologies
- Do NOT use markdown formatting — just plain prose
- Do NOT expose internal implementation details or code references from admin notes — translate them into user-facing language

OUTPUT: Just the narrative text, nothing else.`;

const CLOSEOUT_NOTE_PROMPT = `You analyze admin internal notes for a resolved issue and extract a user-facing resolution summary.

RULES:
- Look at all admin notes and determine if the admin left a closeout note explaining what was found and how it was resolved
- If the notes contain resolution details (root cause, what was fixed, how), write a brief user-facing summary
- Keep it to 1-2 sentences, max 60 words
- Be factual and specific about what was found and fixed
- Do NOT expose internal implementation details, code references, variable names, or technical jargon — translate into language a non-technical user can understand
- Do NOT use markdown formatting — just plain prose
- If the notes are only internal chatter with no meaningful resolution details, respond with exactly: NONE

OUTPUT: Either a brief resolution summary or the word NONE, nothing else.`;

/**
 * Determine changelog category from issue type
 */
function categoryFromType(type: string): ChangelogCategory {
  return type === "feature" ? ChangelogCategory.new_feature : ChangelogCategory.bug_fix;
}

/**
 * Generate an AI narrative for a shipped issue
 */
export async function generateChangelogNarrative(
  issueId: string,
  tenantId: string
): Promise<{ narrative: string; adminCloseoutNote: string | null; category: ChangelogCategory; modelUsed: string }> {
  const issue = await db.issue.findFirst({
    where: { id: issueId, tenantId },
    include: {
      app: { select: { slug: true, displayName: true } },
      _count: { select: { votes: true, comments: true } },
    },
  });

  if (!issue) {
    throw new Error("Issue not found");
  }

  const config = await resolveAiConfiguration(tenantId);
  const MODEL_ID = config.textModel;
  const category = categoryFromType(issue.type);
  if (!config.openrouterKey) return { narrative: `Resolved: ${issue.title}`, adminCloseoutNote: null, category, modelUsed: "manual" };
  const isFeature = category === ChangelogCategory.new_feature;

  // Fetch top comments for context (by vote count)
  const topComments = await db.comment.findMany({
    where: { issueId, tenantId },
    orderBy: { votes: { _count: "desc" } },
    take: 5,
    select: { body: true },
  });

  // Fetch admin internal notes — these often contain resolution details
  const internalNotes = await db.internalNote.findMany({
    where: { issueId, tenantId },
    orderBy: { createdAt: "asc" },
    select: { body: true },
  });

  const systemPrompt = isFeature ? FEATURE_NARRATIVE_PROMPT : BUG_NARRATIVE_PROMPT;

  const contextParts = [
    `**Title:** ${issue.title}`,
    `**App:** ${issue.app.displayName}`,
    `**Description:** ${issue.body}`,
    `**User votes:** ${issue._count.votes}`,
  ];

  if (internalNotes.length > 0) {
    contextParts.push(
      `**Admin notes (internal context about what was found and how it was resolved):**`,
      ...internalNotes.map((n) => `- ${n.body.slice(0, 500)}`)
    );
  }

  if (topComments.length > 0) {
    contextParts.push(
      `**Top community comments:**`,
      ...topComments.map((c) => `- ${c.body.slice(0, 200)}`)
    );
  }

  const userMessage = isFeature
    ? `Write a changelog narrative for this shipped capability:\n\n${contextParts.join("\n")}`
    : `Write a changelog narrative for this shipped bug fix:\n\n${contextParts.join("\n")}\n**Severity:** ${issue.type === "critical" ? "Critical" : "Bug"}`;

  const { text } = await generatePortalText(tenantId, systemPrompt, userMessage);

  // Generate admin closeout note if internal notes exist
  let adminCloseoutNote: string | null = null;
  if (internalNotes.length > 0) {
    const closeoutMessage = `Here are the admin internal notes for this resolved issue:\n\n**Issue title:** ${issue.title}\n**Issue type:** ${issue.type}\n\n**Admin notes:**\n${internalNotes.map((n) => `- ${n.body.slice(0, 500)}`).join("\n")}`;

    const closeoutResult = await generatePortalText(tenantId, CLOSEOUT_NOTE_PROMPT, closeoutMessage);

    const closeoutText = closeoutResult.text.trim();
    if (closeoutText !== "NONE" && closeoutText.length > 0) {
      adminCloseoutNote = closeoutText;
    }
  }

  return {
    narrative: text.trim(),
    adminCloseoutNote,
    category,
    modelUsed: MODEL_ID,
  };
}

/**
 * Generate and save a changelog entry for a shipped issue.
 * Idempotent — skips if an entry already exists.
 */
export async function generateAndSaveChangelogEntry(
  issueId: string,
  tenantId: string
): Promise<{ created: boolean; entryId?: string }> {
  // Check if entry already exists
  const existing = await db.changelogEntry.findFirst({
    where: { issueId, tenantId },
    select: { id: true },
  });

  if (existing) {
    return { created: false, entryId: existing.id };
  }

  // Fetch the issue for title and appId
  const issue = await db.issue.findFirst({
    where: { id: issueId, tenantId },
    select: { title: true, appId: true, type: true },
  });

  if (!issue) {
    throw new Error("Issue not found");
  }

  const { narrative, adminCloseoutNote, category, modelUsed } = await generateChangelogNarrative(issueId, tenantId);

  const entry = await db.changelogEntry.create({
    data: {
      tenantId,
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

  return { created: true, entryId: entry.id };
}
