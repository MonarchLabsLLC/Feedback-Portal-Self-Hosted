import "server-only";
import { completion } from "./flash";
import { resolveAiConfiguration } from "./settings";
export class AiUnavailableError extends Error {}
export async function generatePortalText(tenantId: string, system: string, prompt: string, json = false) {
  const config = await resolveAiConfiguration(tenantId);
  if (!config.openrouterKey) throw new AiUnavailableError("Optional AI is not configured. Continue manually or ask an administrator to configure OpenRouter.");
  try {
    const { response, model } = await completion(config.openrouterKey, {
      model: config.textModel, messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      max_tokens: 2000, ...(json ? { response_format: { type: "json_object" } } : {}),
    }, AbortSignal.timeout(60_000));
    if (!response.ok) throw new Error("Provider request failed");
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim() || text.length > 40_000) throw new Error("Invalid provider response");
    return { text, model };
  } catch { throw new AiUnavailableError("Optional AI is unavailable. Check provider configuration or continue manually."); }
}
export async function testAiConfiguration(tenantId: string, provider: "openrouter" | "openai", purpose: "text" | "agent" = "text") {
  const config = await resolveAiConfiguration(tenantId), key = provider === "openrouter" ? config.openrouterKey : config.openaiKey;
  if (!key) return { ok: false, message: "Provider is not configured." };
  try {
    const signal = AbortSignal.timeout(15_000);
    const response = provider === "openrouter"
      ? (await completion(key, { model: purpose === "agent" ? config.agentModel : config.textModel,
          max_tokens: 32, messages: [{ role: "user", content: "Reply with OK." }] }, signal)).response
      : await fetch("https://api.openai.com/v1/models", {
          headers: { Authorization: "Bearer " + key }, signal, cache: "no-store", redirect: "error",
        });
    return { ok: response.ok, message: response.ok ? "Provider accepted the configuration." : "Provider rejected the configuration. Check key, credits, model access, and rate limits." };
  } catch { return { ok: false, message: "Provider could not be reached." }; }
}
