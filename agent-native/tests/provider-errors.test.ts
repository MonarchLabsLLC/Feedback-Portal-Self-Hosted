import { describe, expect, it, vi } from "vitest";
import { mockEvent, readBody } from "h3";
import { runWithRequestContext } from "@agent-native/core/server";
import { bindFeedbackSession } from "../server/lib/session-binding.js";
import { createFeedbackAgentEngine, setFeedbackAgentTenantProvider } from "../server/lib/feedback-agent-provider.js";
import middleware from "../server/middleware/00-block-agent-protocols.js";

const mock = vi.hoisted(() => ({ mode: "event" }));
vi.mock("@agent-native/core/agent/engine", async importOriginal => ({
  ...await importOriginal<typeof import("@agent-native/core/agent/engine")>(),
  createAISDKEngine: () => ({ capabilities: {}, async *stream() {
    if (mock.mode === "throw") throw new Error("synthetic-provider-secret");
    yield { type: "stop", reason: "error", error: "synthetic-provider-secret", upgradeUrl: "https://example.test/secret", errorCode: "synthetic-provider-secret" };
  } }),
}));

describe("public request and engine boundaries", () => {
  it("inspects provider selection without consuming Core's request body", async () => {
    vi.stubEnv("FEEDBACK_AGENT_HOST_ORIGIN", "https://feedback.example");
    const payload = { message: "Find dark mode requests", engine: "feedback-portal-openrouter" };
    const event = mockEvent("https://feedback.example/agent-native/_agent-native/agent-chat", { method: "POST", headers: { origin: "https://feedback.example", "content-type": "application/json" }, body: JSON.stringify(payload) });
    await middleware(event);
    expect(await readBody(event)).toEqual(payload);
    const spoof = mockEvent("https://feedback.example/agent-native/_agent-native/agent-chat", { method: "POST", headers: { origin: "https://feedback.example", "content-type": "application/json" }, body: JSON.stringify({ engine: "anthropic" }) });
    await expect(middleware(spoof)).rejects.toMatchObject({ statusCode: 400 });
    vi.unstubAllEnvs();
  });
  for (const mode of ["event", "throw"]) it(`redacts ${mode} provider errors before framework diagnostics`, async () => {
    mock.mode = mode;
    setFeedbackAgentTenantProvider({ async resolve() { return { provider: "openrouter", model: "deepseek/deepseek-v4.1-flash", apiKey: "synthetic-host-secret", source: "installation" }; } });
    await runWithRequestContext({ userEmail: "staff@example.test", orgId: "namespace-a" }, async () => {
      bindFeedbackSession({ sessionId: "validated", email: "staff@example.test", tenantId: "namespace-a" });
      const events: unknown[] = [];
      try { for await (const event of createFeedbackAgentEngine().stream({} as never)) events.push(event); }
      catch (error) { events.push(String(error)); }
      expect(JSON.stringify(events)).toContain("OpenRouter assistance is unavailable");
      expect(JSON.stringify(events)).not.toContain("synthetic-");
      expect(JSON.stringify(events)).not.toContain("upgradeUrl");
    });
  });
});
