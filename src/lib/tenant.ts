import { db } from "./db";
import { getCurrentUser } from "./auth";
import { installationName, installationSlug } from "./install-config";

/**
 * Get the current user's tenant ID
 * All database queries should be scoped by this tenant ID
 */
export async function getCurrentTenantId(): Promise<string> {
  const user = await getCurrentUser();
  if (!user?.tenantId) {
    throw new Error("User not authenticated or missing tenant");
  }
  return user.tenantId;
}

/**
 * Verify that a resource belongs to the current user's tenant
 * Use this before any read/write operation
 */
export async function verifyTenantAccess(
  resourceTenantId: string
): Promise<boolean> {
  const currentTenantId = await getCurrentTenantId();
  if (resourceTenantId !== currentTenantId) throw new Error("Installation namespace mismatch");
  return true;
}

/**
 * Create a tenant-scoped where clause for Prisma queries
 */
export async function tenantWhere<T extends Record<string, unknown>>(
  additionalWhere?: T
): Promise<T & { tenantId: string }> {
  const tenantId = await getCurrentTenantId();
  return {
    ...additionalWhere,
    tenantId,
  } as T & { tenantId: string };
}

/**
 * Get or create the installation data namespace
 */
export async function getOrCreateDefaultTenant() {
  const defaultTenant = await db.tenant.upsert({
    where: { slug: installationSlug() },
    update: {},
    create: {
      name: installationName(),
      slug: installationSlug(),
    },
  });
  return defaultTenant;
}
