import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export function credentialEncryptionKey(): Buffer | null {
  const value = process.env.AI_SETTINGS_ENCRYPTION_KEY;
  if (!value) return null;
  if (!/^[a-fA-F0-9]{64}$/.test(value) || [process.env.SESSION_SECRET, process.env.FEEDBACK_AGENT_BRIDGE_SECRET, process.env.FEEDBACK_AGENT_SESSION_SECRET, process.env.BETTER_AUTH_SECRET].includes(value)) throw new Error("AI credential encryption requires an independent 32-byte hex key");
  return Buffer.from(value, "hex");
}
export function encryptCredential(value: string, namespace: string, provider: string) {
  const key = credentialEncryptionKey(); if (!key) throw new Error("Credential persistence is disabled");
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify(["feedback-ai-v1", namespace, provider])));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), encrypted.toString("base64url")].join(".");
}
export function decryptCredential(value: string, namespace: string, provider: string) {
  const key = credentialEncryptionKey(); if (!key) throw new Error("Saved credentials cannot be read without their encryption key");
  const [version, iv, tag, encrypted, extra] = value.split(".");
  if (version !== "v1" || extra || !iv || !tag || !encrypted) throw new Error("Invalid encrypted credential");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(JSON.stringify(["feedback-ai-v1", namespace, provider])));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encrypted, "base64url")), decipher.final()]).toString("utf8");
}
