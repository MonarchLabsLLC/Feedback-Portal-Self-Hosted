import "server-only";
import { resolveAiConfiguration } from "./settings";
export class AiUnavailableError extends Error {}
export async function generatePortalText(tenantId: string, system: string, prompt: string, json = false) {
  const config = await resolveAiConfiguration(tenantId);
  if (!config.openrouterKey) throw new AiUnavailableError("Optional AI is not configured. Continue manually or ask an administrator to configure OpenRouter.");
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST", headers: { Authorization: "Bearer " + config.openrouterKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: config.textModel, messages: [{ role: "system", content: system }, { role: "user", content: prompt }], max_tokens: 2000, ...(json ? { response_format: { type: "json_object" } } : {}) }),
      signal: AbortSignal.timeout(60_000), cache: "no-store",
    });
    if (!response.ok) throw new Error("Provider request failed");
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim() || text.length > 40_000) throw new Error("Invalid provider response");
    return { text, model: config.textModel };
  } catch { throw new AiUnavailableError("Optional AI is unavailable. Check provider configuration or continue manually."); }
}
export async function testAiConfiguration(tenantId: string, provider: "openrouter" | "openai", purpose: "text" | "agent" = "text") {
  const config = await resolveAiConfiguration(tenantId), key = provider === "openrouter" ? config.openrouterKey : config.openaiKey;
  if (!key) return { ok: false, message: "Provider is not configured." };
  try {
    const response = await fetch(provider === "openrouter" ? "https://openrouter.ai/api/v1/chat/completions" : "https://api.openai.com/v1/models", {
      method: provider === "openrouter" ? "POST" : "GET",
      headers: { Authorization: "Bearer "+key, "Content-Type": "application/json" },
      ...(provider === "openrouter" ? { body: JSON.stringify({ model: purpose === "agent" ? config.agentModel : config.textModel, max_tokens: 32, messages: [{ role: "user", content: "Reply with OK." }] }) } : {}),
      signal: AbortSignal.timeout(15_000), cache: "no-store",
    });
    return { ok: response.ok, message: response.ok ? "Provider accepted the configuration." : "Provider rejected the configuration. Check key, credits, model access, and rate limits." };
  } catch { return { ok: false, message: "Provider could not be reached." }; }
}
