import assert from "node:assert/strict";
import test from "node:test";
import {
  canonicalJson,
  hashFeedbackProposal,
} from "../src/modules/agent-native/integrity";
import {
  buildFeedbackHostContext,
  FEEDBACK_HOST_BRIDGE_VERSION,
  FEEDBACK_HOST_MESSAGES,
  isAllowedFeedbackNavigationPath,
  parseTrustedAgentMessage,
} from "../src/modules/agent-native/host-bridge-contract";
import {
  isFeedbackAgentStaffRole,
  resourceSnapshotIsFresh,
  selectionBindingError,
  selectionCanBeActionable,
} from "../src/modules/agent-native/policy";
import {
  executeFeedbackOperationInputSchema,
  prepareFeedbackOperationInputSchema,
  queryFeedbackInputSchema,
} from "../src/modules/agent-native/schemas";
import { settledAgentLaunchUrl } from "../src/modules/agent-native/panel-state";

test("consumed launch tickets are never reused when the dock reopens or changes viewport", () => {
  assert.equal(
    settledAgentLaunchUrl(
      "/agent-native/session-exchange?ticket=one-time",
      "https://feedback.example",
    ),
    "https://feedback.example/agent-native/home",
  );
  assert.equal(
    settledAgentLaunchUrl(
      "https://feedback.example/agent-native/home",
      "https://feedback.example",
    ),
    "https://feedback.example/agent-native/home",
  );
});

test("only staff receive access, not members or trusted reporters", () => {
  for (const role of ["support", "admin", "superadmin"])
    assert.equal(isFeedbackAgentStaffRole(role), true);
  for (const role of ["user", "trusted", "owner", ""])
    assert.equal(isFeedbackAgentStaffRole(role), false);
});
test("exact cohort ceiling and semantic-only counts cannot authorize bulk writes", () => {
  assert.equal(selectionCanBeActionable(200, "keyword"), true);
  assert.equal(selectionCanBeActionable(201, "keyword"), false);
  assert.equal(selectionCanBeActionable(0, "keyword"), false);
  assert.equal(selectionCanBeActionable(2, "semantic"), false);
  assert.equal(selectionCanBeActionable(2, "hybrid"), true);
});
test("selection binds tenant, actor, thread, expiry and exact cardinality", () => {
  const actor = { tenantId: "a", userId: "staff" };
  const selection = {
    tenantId: "a",
    createdById: "staff",
    threadId: "thread",
    expiresAt: new Date(Date.now() + 60_000),
    actionable: true,
    matchedCount: 1,
    snapshots: [{}],
  };
  assert.equal(selectionBindingError(selection, actor, "thread"), null);
  for (const patch of [
    { tenantId: "b" },
    { createdById: "other" },
    { threadId: "other" },
    { expiresAt: new Date(0) },
    { matchedCount: 201 },
    { snapshots: [] },
    { actionable: false },
  ])
    assert.ok(
      selectionBindingError({ ...selection, ...patch }, actor, "thread"),
    );
});
test("proposal hash is canonical and changes when approved business text changes", () => {
  assert.equal(canonicalJson({ b: 2, a: 1 }), canonicalJson({ a: 1, b: 2 }));
  const first = hashFeedbackProposal({
    body: "Thank you",
    patch: { status: "planned" },
  });
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(
    first,
    hashFeedbackProposal({ patch: { status: "planned" }, body: "Thank you" }),
  );
  assert.notEqual(
    first,
    hashFeedbackProposal({ body: "Different", patch: { status: "planned" } }),
  );
});
test("stale and merged resources fail version validation", () => {
  const snapshot = {
    updatedAt: new Date(0).toISOString(),
    canonicalIssueId: null,
  };
  assert.equal(
    resourceSnapshotIsFresh(snapshot, {
      updatedAt: new Date(0),
      canonicalIssueId: null,
    }),
    true,
  );
  assert.equal(
    resourceSnapshotIsFresh(snapshot, {
      updatedAt: new Date(1),
      canonicalIssueId: null,
    }),
    false,
  );
  assert.equal(
    resourceSnapshotIsFresh(snapshot, {
      updatedAt: new Date(0),
      canonicalIssueId: "canonical",
    }),
    false,
  );
  assert.equal(resourceSnapshotIsFresh(snapshot, null), false);
});
test("operations are typed, bulk IDs cannot bypass selections, and execute has only immutable handles", () => {
  assert.equal(
    prepareFeedbackOperationInputSchema.safeParse({
      operation: "bulk_reply",
      selectionId: "selection",
      body: "Thanks",
      kind: "public_comment",
      patch: { status: "planned" },
    }).success,
    true,
  );
  assert.equal(
    prepareFeedbackOperationInputSchema.safeParse({
      operation: "bulk_update",
      issueIds: ["a"],
      patch: { status: "planned" },
    }).success,
    false,
  );
  assert.equal(
    prepareFeedbackOperationInputSchema.safeParse({
      operation: "bulk_update",
      selectionId: "selection",
      patch: { title: "Replace title" },
    }).success,
    false,
  );
  assert.equal(
    prepareFeedbackOperationInputSchema.safeParse({
      operation: "delete_issue",
      issueId: "a",
    }).success,
    false,
  );
  assert.equal(
    executeFeedbackOperationInputSchema.safeParse({
      proposalId: "a",
      proposalHash: "a".repeat(64),
      approved: true,
    }).success,
    false,
  );
  assert.equal(
    queryFeedbackInputSchema.safeParse({ limit: 101 }).success,
    false,
  );
});
test("host messages require exact origin AND frame identity and only safe commands", () => {
  const frame = {};
  const input = {
    origin: "https://feedback.example",
    source: frame,
    expectedOrigin: "https://feedback.example",
    expectedSource: frame,
    data: {
      type: FEEDBACK_HOST_MESSAGES.ready,
      requestId: "one",
      version: FEEDBACK_HOST_BRIDGE_VERSION,
    },
  };
  assert.ok(parseTrustedAgentMessage(input));
  assert.equal(
    parseTrustedAgentMessage({ ...input, origin: "https://evil.example" }),
    null,
  );
  assert.equal(parseTrustedAgentMessage({ ...input, source: {} }), null);
  assert.equal(
    parseTrustedAgentMessage({
      ...input,
      data: { ...input.data, version: "wrong" },
    }),
    null,
  );
  for (const path of [
    "https://evil.example",
    "//evil.example",
    "/api/agent-native/session-tickets",
    "/settings/agent",
    "/\\evil.example",
    "/issues/../api/auth/logout",
  ])
    assert.equal(isAllowedFeedbackNavigationPath(path), false);
  assert.equal(
    isAllowedFeedbackNavigationPath("/issues/issue-one?status=open"),
    true,
  );
  assert.equal(
    parseTrustedAgentMessage({
      ...input,
      data: {
        type: FEEDBACK_HOST_MESSAGES.command,
        requestId: "two",
        command: "eval",
        payload: { code: "danger" },
      },
    }),
    null,
  );
});
test("semantic host context excludes arbitrary query secrets and raw page content", () => {
  const context = buildFeedbackHostContext({
    origin: "https://feedback.example",
    pathname: "/issues/ticket",
    search: `token=secret&appId=app&q=${"x".repeat(900)}`,
    title: "t".repeat(400),
    theme: "dark",
    viewMode: "staff",
    session: { id: "session", connectedAt: "now" },
  });
  assert.equal(context.resource?.id, "ticket");
  assert.equal(context.data.filters.q.length, 200);
  assert.equal(context.title.length, 200);
  assert.equal(JSON.stringify(context).includes("secret"), false);
});
