import { afterEach, expect, it, vi } from "vitest";
import { BACKUP, FLASH, completion, eligible } from "../../src/lib/ai/flash.js";
import { streamFlash } from "../server/lib/flash-engine.js";
const endpoint = {
  tag: "relace/fp4", status: 0, pricing: { prompt: "8e-8", completion: "1e-7", input_cache_read: "6e-9", discount: 0 },
  uptime_last_5m: 100, uptime_last_30m: 100, uptime_last_1d: 100, supported_parameters: ["tools"],
};
afterEach(() => vi.unstubAllGlobals());
it("rejects lower uptime, unsupported tools, promotional and out-of-range pricing", () => {
  for (const entry of [{ uptime_last_30m: 99.99 }, { status: 1 }, { supported_parameters: [] },
    { pricing: { ...endpoint.pricing, discount: .5 } }, { pricing: { ...endpoint.pricing, prompt: "1e-6" } },
    { pricing: { ...endpoint.pricing, input_cache_read: "9e-9" } }, { throughput_last_30m: { p50: 149 } }]) {
    expect(eligible(FLASH, [{ ...endpoint, ...entry }], ["tools"])).toEqual([]);
  }
  expect(eligible(FLASH, [{ ...endpoint, tag: "cohere/fp8", pricing: { ...endpoint.pricing, input_cache_read: "2e-9" } },
    endpoint], ["tools"])).toEqual(["relace/fp4", "cohere/fp8"]);
});
it("fails closed when metadata is unavailable", async () => {
  const fetch = vi.fn(async () => Response.json({ data: {} }));
  vi.stubGlobal("fetch", fetch);
  await expect(completion("test", { model: FLASH }, new AbortController().signal)).rejects.toThrow("No eligible");
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("routes the actual streamed SDK request through the former model once after 503", async () => {
  const requests: Record<string, unknown>[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.endsWith("/endpoints")) {
      expect(init.headers).toBeUndefined();
      const id = url.includes("1214") ? FLASH : BACKUP;
      return Response.json({ data: { id, endpoints: [endpoint] } });
    }
    const req = JSON.parse(String(init.body));
    requests.push(req);
    if (req.model === FLASH) return new Response(null, { status: 503 });
    const chunks = [{ delta: { role: "assistant", content: "Hello" }, finish_reason: null },
      { delta: {}, finish_reason: "stop" }].map(choice => "data: " + JSON.stringify({
        id: "example", object: "chat.completion.chunk", created: 123, model: BACKUP, choices: [{ index: 0, ...choice }],
      }) + "\n\n");
    return new Response(chunks.join("") + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  });
  const events = [];
  for await (const event of streamFlash("test", {
    abortSignal: new AbortController().signal, model: FLASH, systemPrompt: "Be helpful",
    messages: [{ role: "user", content: [{ type: "text", text: "Hi" }] }],
    tools: [{ name: "list", description: "List", inputSchema: { type: "object", properties: {} } }],
  })) events.push(event);
  expect(requests.map(r => r.model)).toEqual([FLASH, BACKUP]);
  for (const req of requests) expect(req).toMatchObject({ stream: true, tools: [{ type: "function" }],
    provider: { only: [endpoint.tag], order: [endpoint.tag], require_parameters: true } });
  expect(events).toContainEqual({ type: "text-delta", text: "Hello" });
  expect(events.at(-1)).toEqual({ type: "stop", reason: "end_turn" });
});
it("does not retry unauthorized requests or change a custom model", async () => {
  const fetch = vi.fn(async (url: string, init: RequestInit) => url.endsWith("/endpoints")
    ? Response.json({ data: { id: FLASH, endpoints: [endpoint] } })
    : new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", fetch);
  for (const model of [FLASH, "custom/id"]) {
    const { response } = await completion("test", { model }, new AbortController().signal);
    expect(response.status).toBe(401);
  }
  await expect(completion("test", { model: FLASH }, AbortSignal.abort())).rejects.toThrow();
  const posted = fetch.mock.calls.filter(([, init]) => init.body);
  expect(posted).toHaveLength(2);
  expect(JSON.parse(String(posted[1][1].body))).toEqual({ model: "custom/id" });
});
