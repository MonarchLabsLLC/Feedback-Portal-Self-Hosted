import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import path from "node:path";
import { mockEvent } from "h3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { runWithRequestContext } from "@agent-native/core/server";
import { bindFeedbackSession } from "../server/lib/session-binding.js";
import { feedbackFrameworkSession } from "../server/lib/framework-identity.js";
import { feedbackChatStorageKey } from "../app/lib/chat-storage.js";
import { feedbackPortalTicketPath } from "../app/lib/ticket-navigation.js";
import {
  attachmentSourceMetadata,
  callFeedbackPortalAction,
  requireApprovedFeedbackPortalToolContext,
  requireFeedbackPortalToolContext,
} from "../server/lib/feedback-portal-bridge.js";
import {
  prepareFeedbackOperationSchema,
  executeFeedbackOperationSchema,
} from "../server/lib/feedback-portal-schemas.js";
import blockNonV1Surfaces from "../server/middleware/00-block-agent-protocols.js";

const toolContext = {
  caller: "tool" as const,
  userEmail: "owner@example.com",
  orgId: "tenant-1",
  threadId: "thread-1",
  runId: "run-1",
  turnId: "turn-1",
};

describe("Feedback Portal sidecar bridge", () => {
  it("allows source-ticket navigation only to exact same-origin issue routes", () => {
    expect(
      feedbackPortalTicketPath("/issues/ticket-1", "https://feedback.example"),
    ).toBe("/issues/ticket-1");
    for (const href of [
      "https://foreign.example/issues/ticket-1",
      "//foreign.example/issues/ticket-1",
      "/api/issues/ticket-1",
      "/issues/new",
      "/issues/ticket-1?token=secret",
      "/issues/ticket-1#secret",
      "javascript:alert(1)",
    ])
      expect(
        feedbackPortalTicketPath(href, "https://feedback.example"),
      ).toBeNull();
  });
  it("namespaces conversation owners and browser state by tenant and actor", () => {
    const product = {
      userId: "actor-1",
      email: "owner@example.com",
      orgId: "tenant-1",
    };
    const a = feedbackFrameworkSession(product);
    const b = feedbackFrameworkSession({ ...product, orgId: "tenant-2" });
    const c = feedbackFrameworkSession({ ...product, userId: "actor-2" });
    expect(a.email).not.toBe(product.email);
    expect(a.email).not.toBe(b.email);
    expect(a.email).not.toBe(c.email);
    expect(feedbackChatStorageKey(a)).not.toBe(feedbackChatStorageKey(b));
    expect(
      feedbackFrameworkSession({ ...product, email: "renamed@example.com" })
        .email,
    ).toBe(a.email);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("fails closed without complete authenticated agent-loop lineage", () => {
    expect(requireFeedbackPortalToolContext({}, undefined)).toBe(false);
    expect(
      requireFeedbackPortalToolContext({}, { ...toolContext, caller: "http" }),
    ).toBe(false);
    expect(
      requireFeedbackPortalToolContext(
        {},
        { ...toolContext, turnId: undefined },
      ),
    ).toBe(false);
    expect(requireFeedbackPortalToolContext({}, toolContext)).toBe(true);
    expect(requireApprovedFeedbackPortalToolContext({}, toolContext)).toBe(
      false,
    );
    expect(
      requireApprovedFeedbackPortalToolContext(
        {},
        {
          ...toolContext,
          approvedToolCallKey: "approved-call-1",
        },
      ),
    ).toBe(true);
  });

  it("accepts only proposal id and proposal hash for execution", () => {
    const proposalHash = "a".repeat(64);
    expect(
      executeFeedbackOperationSchema.parse({
        proposalId: "proposal-1",
        proposalHash,
      }),
    ).toEqual({ proposalId: "proposal-1", proposalHash });
    expect(
      executeFeedbackOperationSchema.safeParse({
        proposalId: "proposal-1",
        proposalHash,
        scheduledAt: new Date().toISOString(),
      }).success,
    ).toBe(false);
  });

  it("publishes a typed operation schema and rejects direct bulk issue IDs", () => {
    const jsonSchema = JSON.stringify(
      z.toJSONSchema(prepareFeedbackOperationSchema),
    );
    expect(z.toJSONSchema(prepareFeedbackOperationSchema).type).toBe("object");

    expect(jsonSchema).not.toContain("(?=");
    expect(jsonSchema).not.toContain("(?!");
    expect(
      prepareFeedbackOperationSchema.safeParse({
        operation: "bulk_reply",
        issueIds: ["one"],
        body: "Thank you",
        kind: "public_comment",
      }).success,
    ).toBe(false);
  });

  it("reduces attachments to bounded metadata without raw content", () => {
    const content = "Feedback Portal brand voice";
    const [metadata] = attachmentSourceMetadata([
      {
        type: "text",
        name: "brand.md",
        contentType: "text/markdown",
        text: content,
      },
    ]);

    expect(metadata).toEqual({
      name: "brand.md",
      contentType: "text/markdown",
      bytes: Buffer.byteLength(content),
      sha256: createHash("sha256").update(content).digest("hex"),
    });
    expect(metadata).not.toHaveProperty("text");
    expect(metadata).not.toHaveProperty("data");
    expect(() =>
      attachmentSourceMetadata([
        {
          type: "text",
          name: "too-large.txt",
          text: "x".repeat(10 * 1024 * 1024 + 1),
        },
      ]),
    ).toThrow("exceeds the 10 MB limit");
  });

  it("signs a short-lived actor/action/body-bound service JWT", async () => {
    vi.stubEnv("FEEDBACK_PORTAL_INTERNAL_URL", "http://127.0.0.1:3000");
    vi.stubEnv("FEEDBACK_AGENT_BRIDGE_SECRET", "s".repeat(64));
    const fetchMock = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      return new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      callFeedbackPortalAction("query-feedback", {}, toolContext),
    ).rejects.toThrow("request-bound");
    const run = {};
    await runWithRequestContext(
      { userEmail: toolContext.userEmail, orgId: toolContext.orgId, run },
      async () => {
        bindFeedbackSession({
          sessionId: "session-1",
          email: toolContext.userEmail,
          tenantId: toolContext.orgId,
          frameworkEmail: "tenant-owner@feedback-agent.internal",
        });
        await expect(
          callFeedbackPortalAction("query-feedback", {}, toolContext),
        ).rejects.toThrow("request-bound");
        await expect(
          callFeedbackPortalAction(
            "query-feedback",
            {},
            {
              ...toolContext,
              userEmail: "tenant-owner@feedback-agent.internal",
              orgId: "foreign-tenant",
            },
          ),
        ).rejects.toThrow("request-bound");
        await runWithRequestContext(
          { userEmail: toolContext.userEmail, orgId: toolContext.orgId, run },
          async () => {
            await expect(
              callFeedbackPortalAction(
                "query-feedback",
                { text: "dark mode" },
                {
                  ...toolContext,
                  userEmail: "tenant-owner@feedback-agent.internal",
                },
              ),
            ).resolves.toEqual({ ok: true });
          },
        );
      },
    );

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(
      "http://127.0.0.1:3000/api/internal/agent-native/actions/query-feedback",
    );
    const rawBody = String(init?.body);
    const authorization = new Headers(init?.headers).get("authorization")!;
    const [, token] = authorization.split(" ");
    const [header, payload, signature] = token.split(".");
    expect(header).toBeTruthy();
    expect(signature).toBeTruthy();
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    expect(claims).toMatchObject({
      iss: "feedback-portal-agent-sidecar",
      aud: "feedback-portal-product-bridge",
      sub: "owner@example.com",
      org: "tenant-1",
      action: "query-feedback",
      bodyHash: createHash("sha256").update(rawBody).digest("hex"),
      threadId: "thread-1",
      runId: "run-1",
      turnId: "turn-1",
    });
    expect(claims.exp - claims.iat).toBe(30);
    expect(claims.nonce).toMatch(/^[A-Za-z0-9_-]{20,160}$/);

    const body = JSON.parse(rawBody);
    expect(body.actor).toEqual({
      email: "owner@example.com",
      tenantId: "tenant-1",
    });
    expect(body.context).toMatchObject({
      sidecarSessionId: "session-1",
      threadId: "thread-1",
      runId: "run-1",
      turnId: "turn-1",
    });
  });

  it("hard-404s disabled pages and direct framework action/protocol surfaces", async () => {
    const blocked = [
      "/agent-native/agent",
      "/agent-native/team",
      "/agent-native/extensions/one",
      "/agent-native/database",
      "/agent-native/settings/organization/integrations/extensions",
      "/agent-native/observability/runs",
      "/agent-native/terminal",
      "/agent-native/_agent-native/actions/query-feedback",
      "/agent-native/_agent-native/org",
      "/agent-native/_agent-native/integrations/openrouter",
      "/agent-native/_agent-native/extensions/one",
      "/agent-native/_agent-native/secrets",
      "/agent-native/_agent-native/resources",
      "/agent-native/_agent-native/sharing",
      "/agent-native/_agent-native/agent-chat/threads/one/share",
      "/agent-native/_agent-native/agent-chat/shared/one",
      "/agent-native/_agent-native/env-vars",
      "/agent-native/_agent-native/builder/connect",
      "/agent-native/_agent-native/connect/status",
      "/agent-native/_agent-native/a2a",
      "/agent-native/_agent-native/mcp",
      "/agent-native/_agent-native/agent-terminal-info",
      "/agent-native/_agent-native/code-execution",
      "/agent-native/.well-known/agent-card.json",
    ];

    for (const pathname of blocked) {
      await expect(
        Promise.resolve().then(() =>
          blockNonV1Surfaces(mockEvent(`http://localhost${pathname}`)),
        ),
      ).rejects.toMatchObject({ statusCode: 404 });
    }
    await expect(
      Promise.resolve().then(() =>
        blockNonV1Surfaces(mockEvent("http://localhost/agent-native/")),
      ),
    ).resolves.toBeUndefined();

    const pageRoutes = readdirSync(path.join(process.cwd(), "app/routes"))
      .filter((file) => file.endsWith(".tsx"))
      .sort();
    expect(pageRoutes).toEqual([
      "_index.tsx",
      "chat.$threadId.tsx",
      "home.tsx",
      "session.tsx",
    ]);
  });
  it("requires the exact browser origin for every framework POST", async () => {
    vi.stubEnv("FEEDBACK_AGENT_HOST_ORIGIN", "https://feedback.example");
    const event = (origin?: string) =>
      mockEvent(
        new Request(
          "https://feedback.example/agent-native/_agent-native/agent-chat",
          { method: "POST", headers: origin ? { origin } : {} },
        ),
      );
    for (const origin of [
      undefined,
      "https://foreign.example",
      "http://feedback.example",
      "https://feedback.example:444",
    ]) {
      await expect(
        Promise.resolve().then(() => blockNonV1Surfaces(event(origin))),
      ).rejects.toMatchObject({ statusCode: 403 });
    }
    await expect(
      Promise.resolve().then(() =>
        blockNonV1Surfaces(event("https://feedback.example")),
      ),
    ).resolves.toBeUndefined();
  });
});
