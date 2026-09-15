import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { accessibleAttachment } from "@/lib/attachment-access";
import { getPresignedDownloadUrl, isStorageConfigured } from "@/lib/storage";
type RouteParams = { params: Promise<{ id: string }> };
export async function GET(_request: NextRequest, { params }: RouteParams) {
 const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
 try {
  const user = await getCurrentUser(); if (!user) return new NextResponse("Unauthorized", { status: 401, headers });
  const attachment = await accessibleAttachment((await params).id, user);
  if (!attachment) return new NextResponse("Not found", { status: 404, headers });
  if (!isStorageConfigured()) return new NextResponse("Optional storage is not configured", { status: 503, headers });
  const signed = await getPresignedDownloadUrl(attachment.storageKey, 600);
  return NextResponse.redirect(signed.downloadUrl, { status: 307, headers });
 } catch { return new NextResponse("Attachment unavailable", { status: 503, headers }); }
}
