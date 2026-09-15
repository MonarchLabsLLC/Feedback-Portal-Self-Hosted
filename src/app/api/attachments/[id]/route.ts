import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { accessibleAttachment } from "@/lib/attachment-access";
import { getPresignedDownloadUrl, deleteFile, isStorageConfigured } from "@/lib/storage";
import { assertSameOrigin } from "@/lib/install-config";
type RouteParams = { params: Promise<{ id: string }> };
const headers = { "Cache-Control": "private, no-store" };
export async function GET(_request: NextRequest, { params }: RouteParams) {
 try {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers });
  const attachment = await accessibleAttachment((await params).id, user);
  if (!attachment) return NextResponse.json({ success: false, error: "Attachment not found" }, { status: 404, headers });
  if (!isStorageConfigured()) return NextResponse.json({ success: false, error: "Optional storage is not configured" }, { status: 503, headers });
  const signed = await getPresignedDownloadUrl(attachment.storageKey, 600);
  return NextResponse.json({ success: true, data: { downloadUrl: signed.downloadUrl, expiresAt: signed.expiresAt.toISOString(), fileName: attachment.fileName, mimeType: attachment.mimeType, sizeBytes: attachment.sizeBytes } }, { headers });
 } catch { return NextResponse.json({ success: false, error: "Attachment unavailable" }, { status: 503, headers }); }
}
export async function DELETE(request: NextRequest, { params }: RouteParams) {
 try {
  const user = await getCurrentUser(); if (!user) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401, headers });
  assertSameOrigin(request);
  const attachment = await accessibleAttachment((await params).id, user);
  if (!attachment) return NextResponse.json({ success: false, error: "Attachment not found" }, { status: 404, headers });
  if (attachment.uploadedByUserId !== user.dbUserId && !["support", "admin", "superadmin"].includes(user.role)) return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403, headers });
  if (isStorageConfigured()) await deleteFile(attachment.storageKey);
  await db.attachment.delete({ where: { id: attachment.id } });
  return NextResponse.json({ success: true, data: { deleted: true } }, { headers });
 } catch { return NextResponse.json({ success: false, error: "Unable to delete attachment" }, { status: 503, headers }); }
}
