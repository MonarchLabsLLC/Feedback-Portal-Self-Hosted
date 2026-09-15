import "server-only";
import { Storage } from "@google-cloud/storage";
let client: Storage | undefined;
function configuredStorage() {
 if (!isStorageConfigured()) throw new Error("Optional Google Cloud Storage is not configured");
 if (!client) {
  const credentials = process.env.GCS_CREDENTIALS ? JSON.parse(process.env.GCS_CREDENTIALS) : undefined;
  client = new Storage({ projectId: process.env.GCS_PROJECT_ID, ...(credentials ? { credentials } : {}) });
 }
 return client.bucket(process.env.GCS_BUCKET_NAME!);
}
export const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"];
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export interface PresignedUploadResult { uploadUrl: string; fileKey: string; expiresAt: Date }
export interface PresignedDownloadResult { downloadUrl: string; expiresAt: Date }
export async function getPresignedUploadUrl(tenantId: string, issueId: string, fileName: string, contentType: string, fileSize: number): Promise<PresignedUploadResult> {
 if (!ALLOWED_MIME_TYPES.includes(contentType) || !Number.isSafeInteger(fileSize) || fileSize <= 0 || fileSize > MAX_FILE_SIZE) throw new Error("Unsupported attachment type or size");
 const safe = fileName.replace(/[^a-zA-Z0-9.-]/g, "_");
 const fileKey = ["feedback", tenantId, issueId, Date.now() + "-" + crypto.randomUUID() + "-" + safe].join("/");
 const expiresAt = new Date(Date.now() + 15 * 60_000);
 const [uploadUrl] = await configuredStorage().file(fileKey).getSignedUrl({ version: "v4", action: "write", expires: expiresAt, contentType });
 return { uploadUrl, fileKey, expiresAt };
}
export async function getPresignedDownloadUrl(fileKey: string, expiresInSeconds = 600): Promise<PresignedDownloadResult> {
 const expiresAt = new Date(Date.now() + Math.min(Math.max(expiresInSeconds, 1), 600) * 1000);
 const [downloadUrl] = await configuredStorage().file(fileKey).getSignedUrl({ version: "v4", action: "read", expires: expiresAt });
 return { downloadUrl, expiresAt };
}
export async function deleteFile(fileKey: string) { await configuredStorage().file(fileKey).delete(); }
export function getFileStream(fileKey: string) { return configuredStorage().file(fileKey).createReadStream(); }
export async function getFileMetadata(fileKey: string) { const [metadata] = await configuredStorage().file(fileKey).getMetadata(); return metadata; }
export function isStorageConfigured() { return Boolean(process.env.GCS_BUCKET_NAME && process.env.GCS_PROJECT_ID && (process.env.GCS_CREDENTIALS || process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.GCS_USE_APPLICATION_DEFAULT_CREDENTIALS === "true")); }
