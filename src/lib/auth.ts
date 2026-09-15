import { getCurrentSession } from "./session";
import { db } from "./db";
import { UserRole } from "@/generated/prisma/client";
import { installationSlug } from "./install-config";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
  dbUserId: string; // The actual database user ID
};

/**
 * Get the current authenticated user from the session
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await getCurrentSession();

  if (!session?.userId) {
    return null;
  }

  // Look up the user from the database
  const dbUser = await db.user.findFirst({
    where: session.authProvider === "dev"
      ? { OR: [{ authProviderId: session.userId }, { id: session.userId }] }
      : { authProviderId: session.userId },
    include: { tenant: true },
  });

  if (!dbUser || dbUser.tenant.slug !== installationSlug()) {
    return null;
  }

  return {
    id: session.userId,
    email: dbUser.email,
    name: dbUser.name || session.name || "User",
    role: dbUser.role,
    tenantId: dbUser.tenantId,
    dbUserId: dbUser.id,
  };
}

/**
 * Check if the current user has one of the specified roles
 */
export async function requireRole(...allowedRoles: UserRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();

  if (!user) {
    throw new Error("Unauthorized: Not authenticated");
  }

  if (!allowedRoles.includes(user.role)) {
    throw new Error(`Unauthorized: Required role ${allowedRoles.join(" or ")}`);
  }

  return user;
}

/**
 * Check if the current user is an admin (admin or superadmin)
 */
export async function requireAdmin(): Promise<CurrentUser> {
  return requireRole(UserRole.admin, UserRole.superadmin);
}

/**
 * Check if the current user is staff (support, admin, or superadmin)
 */
export async function requireStaff(): Promise<CurrentUser> {
  return requireRole(UserRole.support, UserRole.admin, UserRole.superadmin);
}
