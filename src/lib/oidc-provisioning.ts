import "server-only";
import { db } from "@/lib/db";
import { installationSlug, installationName } from "./install-config";
export async function provisionOidcUser(identity: { userId: string; email: string; name: string }) {
 if (!process.env.OWNER_BOOTSTRAP_EMAIL?.trim()) throw new Error("Explicit owner bootstrap address required");
 return db.$transaction(async tx => {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${installationSlug()}))::text`;
  const tenant = await tx.tenant.upsert({ where: { slug: installationSlug() }, update: {}, create: { slug: installationSlug(), name: installationName() } });
  const existing = await tx.user.findUnique({ where: { authProviderId: identity.userId } });
  if (existing && existing.tenantId !== tenant.id) throw new Error("Identity namespace mismatch");
  const emailUser = existing || await tx.user.findUnique({ where: { tenantId_email: { tenantId: tenant.id, email: identity.email } } });
  if (emailUser?.authProviderId && emailUser.authProviderId !== identity.userId) throw new Error("Email already belongs to another subject");
  const bootstrap = !tenant.ownerBootstrappedAt && identity.email === process.env.OWNER_BOOTSTRAP_EMAIL!.trim().toLowerCase();
  const result = emailUser ? await tx.user.update({ where: { id: emailUser.id }, data: { email: identity.email, name: identity.name, authProviderId: identity.userId, ...(bootstrap ? { role: "superadmin" } : {}) } }) :
   await tx.user.create({ data: { email: identity.email, name: identity.name, authProviderId: identity.userId, tenantId: tenant.id, role: bootstrap ? "superadmin" : "user" } });
  if (bootstrap) await tx.tenant.update({ where: { id: tenant.id }, data: { ownerBootstrappedAt: new Date() } });
  return result;
 });
}
