import { BACKUP, FLASH } from "../../../src/lib/ai/flash.js";
import { streamFlash } from "./flash-engine.js";
import { createAISDKEngine, getAgentEngineEntry, registerAgentEngine, type AgentEngine } from "@agent-native/core/agent/engine";
import { getRequestOrgId, getRequestUserEmail } from "@agent-native/core/server";
import { resolveFeedbackPortalConfiguration } from "./feedback-portal-bridge.js";
import { requireFeedbackSessionBinding } from "./session-binding.js";
export type FeedbackAgentProviderConfig = { provider: "openrouter"; model: string; apiKey: string; source: "environment" | "installation" };
export const FEEDBACK_AGENT_ENGINE = "feedback-portal-openrouter";
export interface FeedbackAgentTenantProvider {
  resolve(tenantId: string): Promise<FeedbackAgentProviderConfig>;
}
// Installers can replace the provider interface, but every execution still
// requires a validated request-bound session before resolution.
let tenantProvider: FeedbackAgentTenantProvider = {
  async resolve(tenantId) {
    const binding = requireFeedbackSessionBinding({ email: getRequestUserEmail() ?? "", tenantId });
    return resolveFeedbackPortalConfiguration(binding.sessionId, { email: binding.email, tenantId: binding.tenantId });
  },
};
export function setFeedbackAgentTenantProvider(provider: FeedbackAgentTenantProvider) { tenantProvider = provider; }
export async function resolveFeedbackAgentProvider(tenantId: string): Promise<FeedbackAgentProviderConfig> {
  if (!tenantId) throw new Error("An authenticated portal namespace is required");
  requireFeedbackSessionBinding({ email: getRequestUserEmail() ?? "", tenantId });
  const config = await tenantProvider.resolve(tenantId);
  if (config.provider !== "openrouter" || !config.apiKey || !config.model) throw new Error("Optional model configuration is unavailable");
  return config;
}
export function createFeedbackAgentEngine(): AgentEngine {
  const metadata = createAISDKEngine("openrouter", { allowEnvFallback: false });
  return {
    name: FEEDBACK_AGENT_ENGINE, label: "Feedback Agent",
    defaultModel: FLASH,
    supportedModels: [FLASH, BACKUP], preserveCustomModels: true, capabilities: metadata.capabilities,
    async *stream(options) {
      const config = await resolveFeedbackAgentProvider(getRequestOrgId() ?? "");
      const engine = createAISDKEngine(config.provider, { apiKey: config.apiKey, allowEnvFallback: false, model: config.model });
      // Provider payloads can contain request details. Never propagate them
      // into framework chat history, diagnostics, or the browser.
      try {
        if (config.model === FLASH) {
          yield* streamFlash(config.apiKey, options);
          return;
        }
        for await (const event of engine.stream({ ...options, model: config.model })) {
          if (event.type === "stop" && event.reason === "error") yield { type: "stop", reason: "error", error: "OpenRouter assistance is unavailable. Ask an administrator to test AI Settings." };
          else if (event.type === "tool-call-error") yield { ...event, error: "The model returned an invalid action request." };
          else yield event;
        }
      } catch {
        throw new Error("OpenRouter assistance is unavailable. Ask an administrator to test AI Settings.");
      }
    },
  };
}

export function registerFeedbackAgentEngine() {
  if (getAgentEngineEntry(FEEDBACK_AGENT_ENGINE)) return;
  const engine = createFeedbackAgentEngine();
  registerAgentEngine({ name: engine.name, label: engine.label!, description: "Session-validated portal-owned OpenRouter configuration", defaultModel: engine.defaultModel!, supportedModels: engine.supportedModels!, capabilities: engine.capabilities, requiredEnvVars: [], create: () => createFeedbackAgentEngine() });
  // No provider env credential contract: stream() always resolves through the
  // authenticated host bridge. Core's public custom-engine preflight applies.
}
