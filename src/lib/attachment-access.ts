import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
export async function accessibleAttachment(id: string, user: CurrentUser) {
 const attachment = await db.attachment.findFirst({ where: { id, tenantId: user.tenantId }, include: { issue: true, comment: { include: { issue: true } } } });
 if (!attachment) return null;
 const issue = attachment.issue || attachment.comment?.issue;
 const staff = ["support", "admin", "superadmin"].includes(user.role);
 if (!issue || issue.tenantId !== user.tenantId || (issue.isHidden && !staff && issue.createdByUserId !== user.dbUserId) || (issue.classification === "helpdesk_ticket" && !staff && issue.createdByUserId !== user.dbUserId)) return null;
 return attachment;
}
