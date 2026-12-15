import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import test from "node:test";
import type { CurrentUser } from "../src/lib/auth";
import type { AgentActionRequest } from "../src/modules/agent-native/schemas";
import { Prisma } from "../src/generated/prisma/client";

const configured = process.env.FEEDBACK_AGENT_TEST_DATABASE_URL;
if (!configured)
  throw new Error(
    "Use a dedicated FEEDBACK_AGENT_TEST_DATABASE_URL; existing databases are never accepted by this suite",
  );
const testUrl = new URL(configured);
if (
  testUrl.hostname !== "127.0.0.1" ||
  testUrl.port !== "25432" ||
  testUrl.pathname !== "/feedback_agent_test"
)
  throw new Error(
    "Agent integration tests are restricted to the isolated loopback :25432/feedback_agent_test database",
  );
process.env.DATABASE_URL = configured;
process.env.DATABASE_SSL = "false";
process.env.FEEDBACK_AGENT_ENABLED = "true";
process.env.FEEDBACK_AGENT_WRITES_ENABLED = "true";
process.env.FEEDBACK_AGENT_CONSEQUENTIAL_ENABLED = "true";
process.env.FEEDBACK_AGENT_BRIDGE_SECRET = randomBytes(32).toString("hex");
process.env.FEEDBACK_AGENT_SESSION_SECRET = randomBytes(32).toString("hex");
delete process.env.OPENAI_API_KEY;
delete process.env.OPENROUTER_API_KEY;
delete process.env.RESEND_API_KEY;

test("isolated Agent Native product security and business operations", async (t) => {
  const { db } = await import("../src/lib/db");
  const { dispatchAgentAction } =
    await import("../src/modules/agent-native/service");
  const {
    consumeAgentSessionTicket,
    createAgentSessionTicket,
    getAgentAccessGeneration,
    revokeAgentSidecarSessions,
    validateAgentSidecarSession,
  } = await import("../src/modules/agent-native/session-tickets");
  const { verifyAgentBridgeRequest } =
    await import("../src/modules/agent-native/bridge-signing");
  const { sha256 } = await import("../src/modules/agent-native/integrity");
  const { assertFeedbackAgentBrowserOrigin } =
    await import("../src/modules/agent-native/errors");

  const suffix = randomBytes(6).toString("hex");
  const tenant = await db.tenant.create({
    data: { name: `Agent Test ${suffix}`, slug: `agent-test-${suffix}` },
  });
  const other = await db.tenant.create({
    data: { name: `Other Test ${suffix}`, slug: `agent-other-${suffix}` },
  });
  const admin = await db.user.create({
    data: {
      tenantId: tenant.id,
      email: `admin-${suffix}@example.test`,
      name: "Test Administrator",
      role: "admin",
    },
  });
  const support = await db.user.create({
    data: {
      tenantId: tenant.id,
      email: `support-${suffix}@example.test`,
      name: "Test Support",
      role: "support",
    },
  });
  const member = await db.user.create({
    data: {
      tenantId: tenant.id,
      email: `member-${suffix}@example.test`,
      role: "user",
    },
  });
  const secondMember = await db.user.create({
    data: {
      tenantId: tenant.id,
      email: `secondMember-${suffix}@example.test`,
      role: "user",
    },
  });
  const otherUser = await db.user.create({
    data: { tenantId: other.id, email: admin.email, role: "admin" },
  });
  const appA = await db.app.create({
    data: { slug: `agent-app-a-${suffix}`, displayName: "Test App A" },
  });
  const appB = await db.app.create({
    data: { slug: `agent-app-b-${suffix}`, displayName: "Test App B" },
  });
  const assignee = await db.teamMember.create({
    data: { tenantId: tenant.id, name: "Test Assignee" },
  });
  const otherAssignee = await db.teamMember.create({
    data: { tenantId: other.id, name: "Other Assignee" },
  });
  const issue = (title: string, extra = {}) =>
    db.issue.create({
      data: {
        tenantId: tenant.id,
        createdByUserId: member.id,
        appId: appA.id,
        type: "feature",
        title,
        body: "A detailed reproducible feedback description for testing.",
        ...extra,
      },
    });
  const first = await issue("Add DARK MODE please");
  const second = await issue("Improve appearance", { appId: appB.id });
  const third = await issue("Display preference request");
  await db.comment.create({
    data: {
      issueId: second.id,
      tenantId: tenant.id,
      userId: member.id,
      body: "Please add dark mode to the app",
    },
  });
  await db.internalNote.create({
    data: {
      issueId: third.id,
      tenantId: tenant.id,
      userId: support.id,
      body: "Staff reports demand for dark mode",
    },
  });
  const foreign = await db.issue.create({
    data: {
      tenantId: other.id,
      createdByUserId: otherUser.id,
      appId: appA.id,
      type: "feature",
      title: "Private dark mode",
      body: "This private ticket belongs to a different tenant.",
    },
  });
  await db.issueVote.create({ data: { issueId: first.id, userId: member.id } });
  await db.watcher.createMany({
    data: [first, second, third].map((row) => ({
      issueId: row.id,
      userId: member.id,
    })),
  });
  const asCurrent = (user: typeof admin): CurrentUser => ({
    id: user.id,
    dbUserId: user.id,
    tenantId: user.tenantId,
    role: user.role,
    email: user.email,
    name: user.name ?? "Test User",
  });
  async function login(user = admin) {
    const ticket = await createAgentSessionTicket(
      asCurrent(user),
      await getAgentAccessGeneration(user.id),
    );
    return consumeAgentSessionTicket(ticket.ticket);
  }
  let session = await login();
  const request = (
    action: AgentActionRequest["action"],
    input: unknown,
    overrides: Partial<AgentActionRequest> = {},
  ): AgentActionRequest => ({
    action,
    actor: { email: admin.email, tenantId: tenant.id },
    context: {
      sidecarSessionId: session.sessionId,
      threadId: "test-thread",
      runId: "test-run",
      turnId: randomBytes(6).toString("hex"),
    },
    idempotencyKey: randomBytes(16).toString("hex"),
    input,
    ...overrides,
  });
  const call = (
    action: AgentActionRequest["action"],
    input: unknown,
    overrides: Partial<AgentActionRequest> = {},
  ) =>
    dispatchAgentAction(request(action, input, overrides)) as Promise<
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Each action's heterogeneous JSON contract is asserted in its scenario below.
      Record<string, any>
    >; // test-only result assertions cover heterogeneous action contracts
  const approve = (proposal: Record<string, unknown>) =>
    call(
      "execute-feedback-operation",
      { proposalId: proposal.proposalId, proposalHash: proposal.proposalHash },
      {
        context: {
          sidecarSessionId: session.sessionId,
          threadId: "test-thread",
          runId: "approval-run",
          turnId: "approval-turn",
          approvedToolCallKey: `durable-${proposal.proposalId}`,
        },
      },
    );
  try {
    let cohort: Awaited<ReturnType<typeof call>>;
    await t.test(
      "exact dark-mode counts include comments and notes, not foreign rows or just a truncated page",
      async () => {
        cohort = await call("query-feedback", {
          text: "dark mode",
          types: ["feature"],
          limit: 1,
        });
        assert.equal(cohort.exactMatchedCount, 3);
        assert.equal(cohort.returnedCount, 1);
        assert.equal(cohort.truncated, true);
        assert.equal(cohort.breakdowns.byApp.length, 2);
        assert.equal(cohort.selection.includesAllExactMatches, true);
        assert.match(cohort.coverage.keyword, /internal notes/);
        assert.ok(cohort.issues[0].url.startsWith("/issues/"));
        const saved = await db.feedbackAgentQuerySelection.findUniqueOrThrow({
          where: { id: cohort.selection.id },
        });
        assert.equal((saved.snapshots as unknown[]).length, 3);
        await assert.rejects(
          call("get-feedback-issue", { issueId: foreign.id }),
          /not found/i,
        );
        const detail = await call("get-feedback-issue", { issueId: third.id });
        assert.equal(detail.internalNotes.length, 1);
        assert.equal("engineeringPrompt" in detail, false);
        assert.equal("autoClaudeLink" in detail, false);
      },
    );
    await t.test(
      "malformed legacy relationships cannot expose foreign activity",
      async () => {
        await db.issueVote.create({
          data: { issueId: first.id, userId: otherUser.id },
        });
        await db.watcher.create({
          data: { issueId: first.id, userId: otherUser.id },
        });
        const marker = `foreign-only-private-${suffix}`;
        const foreignComment = await db.comment.create({
          data: {
            issueId: second.id,
            tenantId: tenant.id,
            userId: otherUser.id,
            body: marker,
          },
        });
        const foreignNote = await db.internalNote.create({
          data: {
            issueId: third.id,
            tenantId: tenant.id,
            userId: otherUser.id,
            body: marker,
          },
        });
        try {
          assert.equal(
            (await call("query-feedback", { text: marker })).exactMatchedCount,
            0,
          );
          assert.equal(
            (
              await call("query-feedback", {
                text: "dark mode",
                minimumVotes: 2,
              })
            ).exactMatchedCount,
            0,
          );
          const detail = await call("get-feedback-issue", {
            issueId: first.id,
          });
          assert.equal(detail._count.votes, 1);
          assert.equal(detail._count.watchers, 1);
          assert.equal(detail.watchers.length, 1);
          assert.equal(
            (await call("get-feedback-issue", { issueId: second.id })).comments
              .length,
            1,
          );
          assert.equal(
            (await call("get-feedback-issue", { issueId: third.id }))
              .internalNotes.length,
            1,
          );
        } finally {
          await db.issueVote.delete({
            where: {
              issueId_userId: { issueId: first.id, userId: otherUser.id },
            },
          });
          await db.watcher.delete({
            where: {
              issueId_userId: { issueId: first.id, userId: otherUser.id },
            },
          });
          await db.comment.delete({ where: { id: foreignComment.id } });
          await db.internalNote.delete({ where: { id: foreignNote.id } });
        }
      },
    );
    await t.test(
      "all supported field filters and full-result minimum vote counts",
      async () => {
        await db.issue.update({
          where: { id: first.id },
          data: {
            assignedToMemberId: assignee.id,
            isReviewed: true,
            isLocked: true,
            isHidden: true,
          },
        });
        await db.issueTag.create({ data: { issueId: first.id, tag: "theme" } });
        const filtered = await call("query-feedback", {
          text: "dark mode",
          appIds: [appA.id],
          types: ["feature"],
          statuses: ["open"],
          classifications: ["public_ticket"],
          assignedToMemberIds: [assignee.id],
          minimumVotes: 1,
          isReviewed: true,
          isHidden: true,
          isLocked: true,
          tags: ["THEME"],
          createdFrom: "2020-01-01T00:00:00Z",
          updatedTo: "2099-01-01T00:00:00Z",
        });
        assert.equal(filtered.exactMatchedCount, 1);
        assert.equal(filtered.issues[0].id, first.id);
        assert.equal(
          (
            await call("query-feedback", {
              text: "dark mode",
              unassigned: true,
            })
          ).exactMatchedCount,
          2,
        );
      },
    );
    await t.test(
      "semantic discovery is disclosed as non-exhaustive and cannot save a cohort",
      async () => {
        const semantic = await call("query-feedback", {
          text: "dark mode",
          searchMode: "semantic",
        });
        assert.equal(semantic.selection, null);
        assert.equal(semantic.exactMatchedCount, 0);
        assert.match(semantic.selectionUnavailableReason, /not an exhaustive/);
        assert.match(semantic.coverage.semantic, /unavailable/);
        const hybrid = await call("query-feedback", {
          text: "dark mode",
          searchMode: "hybrid",
        });
        assert.equal(hybrid.exactMatchedCount, 3);
      },
    );
    await t.test(
      "immutable reply-and-planned preview changes nothing, requires durable approval, applies once",
      async () => {
        cohort = await call("query-feedback", { text: "dark mode", limit: 1 });
        const proposal = await call("prepare-feedback-operation", {
          operation: "bulk_reply",
          selectionId: cohort.selection.id,
          kind: "public_comment",
          body: "Thank you for suggesting dark mode. We have planned this improvement.",
          patch: { status: "planned" },
        });
        assert.equal(proposal.preview.targetCount, 3);
        assert.equal(proposal.preview.exactIssueIds.length, 3);
        assert.equal(
          await db.comment.count({ where: { tenantId: tenant.id } }),
          1,
        );
        await assert.rejects(
          call("execute-feedback-operation", {
            proposalId: proposal.proposalId,
            proposalHash: proposal.proposalHash,
          }),
          /Durable human approval/,
        );
        await assert.rejects(
          approve({ ...proposal, proposalHash: "f".repeat(64) }),
          /hash does not match/,
        );
        await assert.rejects(
          db.feedbackAgentActionProposal.update({
            where: { id: proposal.proposalId },
            data: { preview: { tampered: true } },
          }),
          /immutable/,
        );
        const result = await approve(proposal);
        assert.equal(result.succeeded, 3);
        assert.equal(result.failed, 0);
        const counts = await Promise.all([
          db.comment.count({ where: { tenantId: tenant.id } }),
          db.issueEvent.count({ where: { tenantId: tenant.id } }),
          db.notification.count({ where: { tenantId: tenant.id } }),
        ]);
        assert.equal(counts[0], 4);
        assert.equal(counts[1], 6);
        assert.ok(counts[2] > 0);
        const replay = await approve(proposal);
        assert.deepEqual(replay, result);
        assert.deepEqual(
          await Promise.all([
            db.comment.count({ where: { tenantId: tenant.id } }),
            db.issueEvent.count({ where: { tenantId: tenant.id } }),
            db.notification.count({ where: { tenantId: tenant.id } }),
          ]),
          counts,
        );
        await assert.rejects(
          db.feedbackAgentActionExecution.update({
            where: { id: result.executionId },
            data: { result: {} },
          }),
          /immutable/,
        );
      },
    );
    await t.test(
      "stale text, votes, watchers and inactive assignees cannot silently change an approved preview",
      async () => {
        const proposal = await call("prepare-feedback-operation", {
          operation: "update_issue",
          issueId: second.id,
          patch: { status: "investigating" },
        });
        await db.issueVote.create({
          data: { issueId: second.id, userId: support.id },
        });
        const result = await approve(proposal);
        assert.equal(result.skippedStale, 1);
        assert.equal(result.succeeded, 0);
        const assignment = await call("prepare-feedback-operation", {
          operation: "update_issue",
          issueId: second.id,
          patch: { assignedToMemberId: assignee.id },
        });
        await db.teamMember.update({
          where: { id: assignee.id },
          data: { isActive: false },
        });
        assert.equal((await approve(assignment)).skippedStale, 1);
        await db.teamMember.update({
          where: { id: assignee.id },
          data: { isActive: true },
        });
        const edited = await call("prepare-feedback-operation", {
          operation: "update_issue",
          issueId: second.id,
          patch: { status: "open" },
        });
        await db.issue.update({
          where: { id: second.id },
          data: { title: "Edited after preview" },
        });
        assert.equal((await approve(edited)).skippedStale, 1);
      },
    );
    await t.test(
      "selection binding, expiry, 200-item ceiling and tenant ownership reject bypasses",
      async () => {
        const selection = (await call("query-feedback", { text: "dark mode" }))
          .selection;
        const prepare = {
          operation: "bulk_update",
          selectionId: selection.id,
          patch: { status: "planned" },
        };
        await assert.rejects(
          call("prepare-feedback-operation", prepare, {
            context: {
              ...request("query-feedback", {}).context,
              threadId: "wrong-thread",
            },
          }),
          /another tenant, actor, or conversation/,
        );
        await assert.rejects(db.feedbackAgentQuerySelection.update({
          where: { id: selection.id },
          data: { expiresAt: new Date(0) },
        }), /immutable/);
        const original = await db.feedbackAgentQuerySelection.findUniqueOrThrow({ where: { id: selection.id } });
        const { id: _id, ...expiredData } = original;
        void _id;
        const expired = await db.feedbackAgentQuerySelection.create({ data: { ...expiredData, query: original.query as Prisma.InputJsonValue, snapshots: original.snapshots as Prisma.InputJsonValue, expiresAt: new Date(0) } });
        await assert.rejects(
          call("prepare-feedback-operation", { ...prepare, selectionId: expired.id }),
          /expired/,
        );
        await db.issue.createMany({
          data: Array.from({ length: 201 }, (_, i) => ({
            tenantId: tenant.id,
            createdByUserId: member.id,
            appId: appA.id,
            type: "bug" as const,
            title: `oversized cohort ${i}`,
            body: "A separate large exact cohort to test the bulk ceiling.",
          })),
        });
        const oversized = await call("query-feedback", {
          text: "oversized cohort",
          limit: 1,
        });
        assert.equal(oversized.exactMatchedCount, 201);
        assert.equal(oversized.selection, null);
        assert.match(oversized.selectionUnavailableReason, /narrow.*200/);
        await assert.rejects(
          call("prepare-feedback-operation", {
            operation: "update_issue",
            issueId: foreign.id,
            patch: { status: "planned" },
          }),
          /not found/i,
        );
        await assert.rejects(
          call("prepare-feedback-operation", {
            operation: "update_issue",
            issueId: first.id,
            patch: { assignedToMemberId: otherAssignee.id },
          }),
          /Assignee/,
        );
      },
    );
    await t.test(
      "merge transfers votes and watcher preferences once; self/cross-tenant merges fail",
      async () => {
        const canonical = await issue("Canonical merge ticket");
        const duplicate = await issue("Duplicate merge ticket");
        await db.issueVote.createMany({
          data: [
            { issueId: canonical.id, userId: member.id },
            { issueId: duplicate.id, userId: member.id },
            { issueId: duplicate.id, userId: support.id },
            { issueId: duplicate.id, userId: otherUser.id },
          ],
        });
        await db.watcher.create({
          data: {
            issueId: duplicate.id,
            userId: member.id,
            emailEnabled: false,
          },
        });
        await db.watcher.create({
          data: { issueId: duplicate.id, userId: otherUser.id },
        });
        const proposal = await call("prepare-feedback-operation", {
          operation: "merge_duplicate",
          canonicalIssueId: canonical.id,
          duplicateIssueId: duplicate.id,
        });
        const result = await approve(proposal);
        assert.equal(
          await db.issueVote.count({
            where: { issueId: canonical.id, userId: otherUser.id },
          }),
          0,
        );
        assert.equal(
          await db.watcher.count({
            where: { issueId: canonical.id, userId: otherUser.id },
          }),
          0,
        );
        assert.equal(result.succeeded, 1);
        assert.equal(result.targets[0].result.votesTransferred, 1);
        const watcher = await db.watcher.findUniqueOrThrow({
          where: {
            issueId_userId: { issueId: canonical.id, userId: member.id },
          },
        });
        assert.equal(watcher.emailEnabled, false);
        assert.equal(
          await db.issueVote.count({ where: { issueId: canonical.id } }),
          2,
        );
        assert.deepEqual(await approve(proposal), result);
        assert.equal(
          await db.issueEvent.count({
            where: {
              tenantId: tenant.id,
              issueId: { in: [canonical.id, duplicate.id] },
            },
          }),
          2,
        );
        await assert.rejects(
          call("prepare-feedback-operation", {
            operation: "merge_duplicate",
            canonicalIssueId: first.id,
            duplicateIssueId: first.id,
          }),
          /itself/,
        );
        await assert.rejects(
          call("prepare-feedback-operation", {
            operation: "merge_duplicate",
            canonicalIssueId: first.id,
            duplicateIssueId: foreign.id,
          }),
          /not found/i,
        );
      },
    );
    await t.test(
      "creation, internal notes, helpdesk reply and shipped changelog effects do not repeat",
      async () => {
        const creation = await call("prepare-feedback-operation", {
          operation: "create_issue",
          appId: appA.id,
          type: "feature",
          title: "New agent-created issue",
          body: "A detailed new feedback request created only after durable approval.",
        });
        const created = await approve(creation);
        assert.equal(created.succeeded, 1);
        assert.deepEqual(await approve(creation), created);
        const helpdesk = await issue("Helpdesk test ticket", {
          classification: "helpdesk_ticket",
          isHidden: true,
        });
        const reply = await call("prepare-feedback-operation", {
          operation: "add_reply",
          issueId: helpdesk.id,
          kind: "helpdesk_reply",
          body: "Your service is back online. Thank you for your patience.",
          sendEmail: true,
        });
        const replied = await approve(reply);
        assert.equal(replied.succeeded, 1);
        assert.equal(replied.targets[0].notificationWarnings.length, 1);
        assert.deepEqual(await approve(reply), replied);
        assert.equal(
          await db.comment.count({
            where: { issueId: helpdesk.id, isHelpdeskReply: true },
          }),
          1,
        );
        const note = await call("prepare-feedback-operation", {
          operation: "add_reply",
          issueId: helpdesk.id,
          kind: "internal_note",
          body: "Internal resolution evidence",
        });
        assert.equal((await approve(note)).succeeded, 1);
        const shipped = await call("prepare-feedback-operation", {
          operation: "update_issue",
          issueId: helpdesk.id,
          patch: { status: "shipped" },
        });
        const shippedResult = await approve(shipped);
        assert.equal(shippedResult.succeeded, 1);
        assert.equal(shippedResult.targets[0].notificationWarnings.length, 0);
        assert.deepEqual(await approve(shipped), shippedResult);
        assert.equal(
          await db.issueEvent.count({
            where: { issueId: helpdesk.id, type: "status_changed" },
          }),
          1,
        );
      },
    );
    await t.test(
      "support can operate workflow but not content; member/secondMember sessions and future actions fail closed",
      async () => {
        session = await login(support);
        const supportOverrides = {
          actor: { email: support.email, tenantId: tenant.id },
        };
        await assert.rejects(
          call(
            "prepare-feedback-operation",
            {
              operation: "update_issue",
              issueId: first.id,
              patch: { title: "Cannot rewrite this title" },
            },
            supportOverrides,
          ),
          /Only administrators/,
        );
        const supportQuery = await call(
          "query-feedback",
          { text: "dark mode" },
          supportOverrides,
        );
        assert.ok(supportQuery.exactMatchedCount > 0);
        await assert.rejects(
          createAgentSessionTicket(asCurrent(member), 0),
          /staff only/,
        );
        await assert.rejects(
          createAgentSessionTicket(asCurrent(secondMember), 0),
          /staff only/,
        );
        session = await login();
        process.env.FEEDBACK_AGENT_WRITES_ENABLED = "false";
        await assert.rejects(
          call("prepare-feedback-operation", {
            operation: "update_issue",
            issueId: first.id,
            patch: { status: "open" },
          }),
          /writes are disabled/,
        );
        process.env.FEEDBACK_AGENT_WRITES_ENABLED = "true";
      },
    );
    await t.test(
      "successful shipped changelog generation occurs once on durable retry",
      async () => {
        const originalFetch = globalThis.fetch;
        let generations = 0;
        globalThis.fetch = async (input) => {
          const url = String(input instanceof Request ? input.url : input);
          const model = "deepseek/deepseek-v4.1-flash-1214";
          if (url === "https://openrouter.ai/api/v1/models/" + model + "/endpoints") {
            return Response.json({ data: { id: model, endpoints: [{
              tag: "relace/fp4", status: 0, uptime_last_5m: 100, uptime_last_30m: 100, uptime_last_1d: 100,
              pricing: { prompt: "8e-8", completion: "1e-7", input_cache_read: "6e-9", discount: 0 },
              supported_parameters: ["response_format"],
            }] } });
          }
          if (url !== "https://openrouter.ai/api/v1/chat/completions")
            throw new Error(
              "Unexpected network request in isolated changelog test",
            );
          generations++;
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: "Dark mode is now available. You can work comfortably at night." } }],
            }),
            { headers: { "content-type": "application/json" } },
          );
        };
        try {
          process.env.OPENROUTER_API_KEY = "synthetic-test-key";
          const target = await issue("Shipped changelog success test");
          const proposal = await call("prepare-feedback-operation", {
            operation: "update_issue",
            issueId: target.id,
            patch: { status: "shipped" },
          });
          const result = await approve(proposal);
          assert.equal(result.succeeded, 1);
          assert.deepEqual(result.targets[0].notificationWarnings, []);
          assert.equal(
            await db.changelogEntry.count({
              where: { tenantId: tenant.id, issueId: target.id },
            }),
            1,
          );
          assert.equal(generations, 1);
          assert.deepEqual(await approve(proposal), result);
          assert.equal(generations, 1);
        } finally {
          globalThis.fetch = originalFetch;
          delete process.env.OPENROUTER_API_KEY;
        }
      },
    );
    await t.test(
      "concurrent approved retries share one target execution and receipt",
      async () => {
        const target = await issue("Concurrent approved retry ticket");
        const proposal = await call("prepare-feedback-operation", {
          operation: "add_reply",
          issueId: target.id,
          kind: "public_comment",
          body: "One approved reply despite concurrent retries.",
        });
        const attempts = await Promise.all([
          approve(proposal),
          approve(proposal),
        ]);
        assert.equal(attempts[0].executionId, attempts[1].executionId);
        assert.equal(
          await db.comment.count({
            where: { issueId: target.id, tenantId: tenant.id },
          }),
          1,
        );
        assert.equal(
          await db.issueEvent.count({
            where: {
              issueId: target.id,
              tenantId: tenant.id,
              type: "comment_added",
            },
          }),
          1,
        );
        assert.equal((await approve(proposal)).succeeded, 1);
      },
    );
    await t.test(
      "one-time tickets, generation races, logout and actor/tenant revocation also revoke running actions",
      async () => {
        const ticket = await createAgentSessionTicket(
          asCurrent(admin),
          await getAgentAccessGeneration(admin.id),
        );
        const exchanges = await Promise.allSettled([
          consumeAgentSessionTicket(ticket.ticket),
          consumeAgentSessionTicket(ticket.ticket),
        ]);
        assert.equal(
          exchanges.filter((item) => item.status === "fulfilled").length,
          1,
        );
        await assert.rejects(
          consumeAgentSessionTicket(ticket.ticket),
          /invalid|consumed/i,
        );
        session = await login();
        const signedIdentity = {
          sessionId: session.sessionId,
          email: admin.email,
          tenantId: tenant.id,
        };
        await assert.rejects(
          validateAgentSidecarSession({
            ...signedIdentity,
            tenantId: other.id,
          }),
          /invalid/,
        );
        const generation = await getAgentAccessGeneration(admin.id);
        await revokeAgentSidecarSessions(admin.id);
        await assert.rejects(
          validateAgentSidecarSession(signedIdentity),
          /revoked/,
        );
        await assert.rejects(
          call("query-feedback", { text: "dark mode" }),
          /revoked/,
        );
        await assert.rejects(
          createAgentSessionTicket(asCurrent(admin), generation),
          /access changed/,
        );
        session = await login();
        await db.user.update({
          where: { id: admin.id },
          data: { role: "user" },
        });
        await assert.rejects(
          call("query-feedback", { text: "dark mode" }),
          /staff only/,
        );
        await db.user.update({
          where: { id: admin.id },
          data: { role: "admin" },
        });
      },
    );
    await t.test(
      "signed bridge rejects signature, action, body, actor, lineage and nonce replay",
      async () => {
        const body = request("query-feedback", { text: "dark mode" });
        const raw = JSON.stringify(body);
        const sign = (
          patch = {},
          secret = process.env.FEEDBACK_AGENT_BRIDGE_SECRET!,
        ) => {
          const now = Math.floor(Date.now() / 1000);
          const header = Buffer.from(
            JSON.stringify({ alg: "HS256", typ: "JWT" }),
          ).toString("base64url");
          const claims = {
            iss: "feedback-portal-agent-sidecar",
            aud: "feedback-portal-product-bridge",
            sub: admin.email,
            org: tenant.id,
            action: body.action,
            bodyHash: sha256(raw),
            nonce: randomBytes(24).toString("base64url"),
            threadId: body.context.threadId,
            runId: body.context.runId,
            turnId: body.context.turnId,
            iat: now,
            exp: now + 30,
            ...patch,
          };
          const payload = Buffer.from(JSON.stringify(claims)).toString(
            "base64url",
          );
          return `${header}.${payload}.${createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url")}`;
        };
        const bridgeRequest = (token: string) =>
          new Request(
            "http://localhost/api/internal/agent-native/actions/query-feedback",
            { method: "POST", headers: { authorization: `Bearer ${token}` } },
          );
        const valid = bridgeRequest(sign());
        await verifyAgentBridgeRequest(valid, raw, body.action);
        await assert.rejects(
          verifyAgentBridgeRequest(valid, raw, body.action),
          /replayed/,
        );
        for (const patch of [
          { sub: member.email },
          { org: other.id },
          { threadId: "wrong" },
          { action: "execute-feedback-operation" },
          { exp: 0 },
          { bodyHash: "bad" },
          { nonce: "short" },
        ])
          await assert.rejects(
            verifyAgentBridgeRequest(
              bridgeRequest(sign(patch)),
              raw,
              body.action,
            ),
          );
        await assert.rejects(
          verifyAgentBridgeRequest(
            bridgeRequest(sign({}, "wrong-secret")),
            raw,
            body.action,
          ),
          /signature/,
        );
        await assert.rejects(
          verifyAgentBridgeRequest(
            bridgeRequest(sign()),
            `${raw} `,
            body.action,
          ),
          /claims/,
        );
        process.env.PORTAL_ORIGIN = "https://feedback.example";
        assertFeedbackAgentBrowserOrigin(
          new Request(
            "https://feedback.example/api/agent-native/session-tickets",
            { headers: { origin: "https://feedback.example" } },
          ),
        );
        assert.throws(
          () =>
            assertFeedbackAgentBrowserOrigin(
              new Request(
                "https://feedback.example/api/agent-native/session-tickets",
                { headers: { origin: "https://evil.example" } },
              ),
            ),
          /exact portal origin/,
        );
        process.env.FEEDBACK_AGENT_ENABLED = "false";
        await assert.rejects(call("query-feedback", {}), /disabled/);
      },
    );
  } finally {
    // The suite's exact fixture tenants only; the URL guard above forbids any
    // existing/shared/production database. No broad cleanup or database drop.
    await db.tenant.deleteMany({
      where: { id: { in: [tenant.id, other.id] } },
    });
    await db.app.deleteMany({ where: { id: { in: [appA.id, appB.id] } } });
    await db.$disconnect();
  }
});
