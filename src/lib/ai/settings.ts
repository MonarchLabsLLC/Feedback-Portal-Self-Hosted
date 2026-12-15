import "server-only";
import { db } from "@/lib/db";
import { credentialEncryptionKey, encryptCredential, decryptCredential } from "./credential-crypto";
import { z } from "zod";
import { FLASH } from "./flash";
export const DEFAULT_TEXT_MODEL = FLASH;
const model = z.string().trim().min(3).max(150).regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.:-]+$/);
export const settingsInput = z.object({
  openrouterKey: z.string().trim().min(8).max(4096).optional(),
  openaiKey: z.string().trim().min(8).max(4096).optional(),
  textModel: model.optional(), agentModel: model.optional(),
}).strict();
export const settingFields = ["openrouterKey", "openaiKey", "textModel", "agentModel"] as const;
export async function resolveAiConfiguration(tenantId: string) {
  if (!tenantId) throw new Error("An installation namespace is required");
  const saved = await db.aiSetting.findUnique({ where: { tenantId } });
  return {
    openrouterKey: saved?.openrouterKey ? decryptCredential(saved.openrouterKey, tenantId, "openrouter") : process.env.OPENROUTER_API_KEY?.trim() || null,
    openaiKey: saved?.openaiKey ? decryptCredential(saved.openaiKey, tenantId, "openai") : process.env.OPENAI_API_KEY?.trim() || null,
    textModel: saved?.textModel || process.env.FEEDBACK_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL,
    agentModel: saved?.agentModel || process.env.FEEDBACK_AGENT_MODEL?.trim() || DEFAULT_TEXT_MODEL,
    source: saved?.openrouterKey ? "installation" as const : "environment" as const,
  };
}
export async function maskedAiSettings(tenantId: string) {
  const saved = await db.aiSetting.findUnique({ where: { tenantId } });
  const persistenceEnabled = Boolean(credentialEncryptionKey());
  const keyInfo = (savedKey: string | null | undefined, envKey: string | undefined) => ({
    configured: Boolean(savedKey || envKey?.trim()), masked: savedKey || envKey?.trim() ? "••••••••" : null,
    source: savedKey ? "saved" : envKey?.trim() ? "environment" : "unset",
    available: !savedKey || persistenceEnabled,
  });
  return {
    persistenceEnabled,
    openrouter: keyInfo(saved?.openrouterKey, process.env.OPENROUTER_API_KEY),
    openai: keyInfo(saved?.openaiKey, process.env.OPENAI_API_KEY),
    textModel: { value: saved?.textModel || process.env.FEEDBACK_TEXT_MODEL?.trim() || DEFAULT_TEXT_MODEL, source: saved?.textModel ? "saved" : "environment" },
    agentModel: { value: saved?.agentModel || process.env.FEEDBACK_AGENT_MODEL?.trim() || DEFAULT_TEXT_MODEL, source: saved?.agentModel ? "saved" : "environment" },
  };
}
export async function updateAiSettings(tenantId: string, body: unknown) {
  const input = settingsInput.parse(body);
  if ((input.openrouterKey || input.openaiKey) && !credentialEncryptionKey()) throw new Error("Credential persistence is disabled");
  const data = {
    ...(input.openrouterKey ? { openrouterKey: encryptCredential(input.openrouterKey, tenantId, "openrouter") } : {}),
    ...(input.openaiKey ? { openaiKey: encryptCredential(input.openaiKey, tenantId, "openai") } : {}),
    ...(input.textModel ? { textModel: input.textModel } : {}),
    ...(input.agentModel ? { agentModel: input.agentModel } : {}),
  };
  await db.aiSetting.upsert({ where: { tenantId }, update: data, create: { tenantId, ...data } });
  return maskedAiSettings(tenantId);
}
export async function clearAiSettings(tenantId: string, fields: (typeof settingFields)[number][]) {
  await db.aiSetting.updateMany({ where: { tenantId }, data: Object.fromEntries(fields.map(field => [field, null])) });
  return maskedAiSettings(tenantId);
}
