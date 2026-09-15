import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runWithRequestContext } from "@agent-native/core/server";
import { bindFeedbackSession } from "../server/lib/session-binding.js";
import { FEEDBACK_AGENT_ENGINE, registerFeedbackAgentEngine, resolveFeedbackAgentProvider } from "../server/lib/feedback-agent-provider.js";
import { resolveEngine, isResolvedEngineUsableForRequest } from "@agent-native/core/agent/engine";

describe("server-only host AI configuration", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it("the actual public engine resolver/preflight uses the custom host contract without ambient keys", async () => {
    registerFeedbackAgentEngine(); vi.stubEnv("AGENT_ENGINE",FEEDBACK_AGENT_ENGINE);
    const engine = await resolveEngine({});
    expect(engine.name).toBe(FEEDBACK_AGENT_ENGINE);
    expect(await isResolvedEngineUsableForRequest(engine)).toBe(true);
  });
  it("never falls back to a process key without an authenticated request binding", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "synthetic-forbidden-environment-key");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    await expect(resolveFeedbackAgentProvider("namespace-a")).rejects.toThrow("request-bound");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("binds the short-lived signed request to the real actor, namespace, session and body", async () => {
    vi.stubEnv("FEEDBACK_PORTAL_INTERNAL_URL", "http://127.0.0.1:3000");
    vi.stubEnv("FEEDBACK_AGENT_BRIDGE_SECRET", "b".repeat(64));
    const fetch = vi.fn(async (_url: unknown, _init: unknown) => Response.json({data:{provider:"openrouter",model:"deepseek/deepseek-v4.1-flash",apiKey:"synthetic-host-key",source:"installation"}}));
    vi.stubGlobal("fetch", fetch);
    await runWithRequestContext({userEmail:"opaque@feedback-agent.internal",orgId:"namespace-a"}, async () => {
      bindFeedbackSession({sessionId:"validated-session",email:"staff@example.test",frameworkEmail:"opaque@feedback-agent.internal",tenantId:"namespace-a"});
      await expect(resolveFeedbackAgentProvider("namespace-b")).rejects.toThrow("request-bound");
      expect((await resolveFeedbackAgentProvider("namespace-a")).apiKey).toBe("synthetic-host-key");
    });
    const [url, request] = fetch.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toBe("http://127.0.0.1:3000/api/internal/agent-native/configuration/resolve");
    const body = String(request.body);
    expect(JSON.parse(body)).toEqual({sessionId:"validated-session",actor:{email:"staff@example.test",tenantId:"namespace-a"}});
    const token = new Headers(request.headers).get("authorization")!.split(" ")[1];
    const claims = JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString());
    expect(claims).toMatchObject({sub:"staff@example.test",org:"namespace-a",action:"resolve-ai-configuration",bodyHash:createHash("sha256").update(body).digest("hex")});
    expect(claims.exp-claims.iat).toBe(30); expect(claims.nonce).toBeTruthy();
    expect(body).not.toContain("synthetic-host-key");
  });
  it("fails closed and hides unexpected server/provider errors", async () => {
    vi.stubEnv("FEEDBACK_PORTAL_INTERNAL_URL", "http://127.0.0.1:3000");
    vi.stubEnv("FEEDBACK_AGENT_BRIDGE_SECRET", "b".repeat(64));
    vi.stubGlobal("fetch", async () => Response.json({error:{message:"synthetic-secret-never-echo"}},{status:503}));
    await runWithRequestContext({userEmail:"staff@example.test",orgId:"namespace-a"}, async () => {
      bindFeedbackSession({sessionId:"validated-session",email:"staff@example.test",tenantId:"namespace-a"});
      try { await resolveFeedbackAgentProvider("namespace-a"); throw Error("Expected refusal"); }
      catch (error) { expect(String(error)).toContain("bridge unavailable"); expect(String(error)).not.toContain("synthetic-secret-never-echo"); }
    });
  });
});
