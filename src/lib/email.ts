import { Resend } from "resend";
import { portalBrand } from "./branding";
export interface EmailMessage { subject: string; html: string; text: string; }
export const shouldSendShippedStatusEmail = (status: string) => status === "shipped";
export const isEmailConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
const escape = (s: string) => s.replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]!));
const line = (s: string) => s.replace(/[\r\n]/g, " ").trim();
export async function sendEmail(options: { to: string | string[]; subject: string; html: string; text?: string }): Promise<boolean> {
  if (!isEmailConfigured()) return false;
  try {
    const result = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: process.env.EMAIL_FROM!, ...options });
    return !result.error;
  } catch { return false; }
}
function message(title: string, recipientName: string, issueTitle: string, issueId: string, details: string): EmailMessage {
  const origin = (process.env.PORTAL_ORIGIN || "").replace(/\/$/, ""), url = origin+"/issues/"+encodeURIComponent(issueId);
  const subject = "["+line(portalBrand)+"] "+line(title)+": "+line(issueTitle);
  return { subject, html: '<!DOCTYPE html><html><body style="font-family:system-ui;padding:24px;max-width:600px"><h2>'+escape(portalBrand)+'</h2><h3>'+escape(title)+'</h3><p>Hi '+escape(recipientName)+',</p><p>'+escape(details)+'</p><p>'+escape(issueTitle)+'</p><p><a href="'+escape(url)+'">View feedback</a></p><p><a href="'+escape(origin+'/settings')+'">Notification preferences</a></p></body></html>',
    text: title+"\n\nHi "+recipientName+",\n\n"+details+"\n\n"+issueTitle+"\n"+url+"\n\nNotification preferences: "+origin+"/settings" };
}
export function generateShippedStatusEmail(p: { recipientName: string; issueTitle: string; issueId: string }) {
  return message("Your feedback has shipped", p.recipientName, p.issueTitle, p.issueId, "The team marked this feedback as shipped. Sign in to see the update.");
}
export function generateStatusChangeEmail(p: { recipientName: string; issueTitle: string; issueId: string; oldStatus: string; newStatus: string }) {
  return message("Status update", p.recipientName, p.issueTitle, p.issueId, "Status changed from "+p.oldStatus+" to "+p.newStatus+".");
}
export function generateNewCommentEmail(p: { recipientName: string; issueTitle: string; issueId: string; commenterName: string; commentBody: string; isStaffReply: boolean }) {
  return message(p.isStaffReply ? "Staff reply" : "New comment", p.recipientName, p.issueTitle, p.issueId, p.commenterName+": "+p.commentBody);
}
export async function sendNotificationEmail(p: { to: string; userName: string; issueTitle: string; issueId: string; notificationType: string; details: string }) {
  return { success: await sendEmail({ to: p.to, ...message(p.notificationType.replaceAll("_", " "), p.userName, p.issueTitle, p.issueId, p.details) }) };
}
