// Installer-owned configuration. No privileged account fallbacks.
export const installationSlug = () => process.env.INSTALLATION_SLUG?.trim() || "feedback-portal";
export const installationName = () => process.env.INSTALLATION_NAME?.trim() || "Feedback Portal";
export const developmentLoginEnabled = () => process.env.NODE_ENV === "development" && process.env.DEV_LOGIN_ENABLED === "true" && Boolean(process.env.DEV_LOGIN_EMAIL?.trim());
const local = (u: URL) => u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
export function portalOrigin() {
  const u = new URL(process.env.PORTAL_ORIGIN || "");
  if (u.pathname !== "/" || u.search || u.hash || u.username || u.password || (u.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && local(u)))) throw new Error("Set PORTAL_ORIGIN to your exact HTTPS origin (local HTTP is development-only)");
  return u.origin;
}
export function authenticationConfigured() {
  try {
    portalOrigin(); const issuer = new URL(process.env.OIDC_ISSUER || "");
    return Boolean(!issuer.username && !issuer.password && !issuer.search && !issuer.hash && process.env.OIDC_CLIENT_ID?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.OWNER_BOOTSTRAP_EMAIL?.trim() || "") && process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32 &&
      (issuer.protocol === "https:" || (process.env.NODE_ENV !== "production" && process.env.OIDC_ALLOW_LOCAL_HTTP === "true" && local(issuer))));
  } catch { return false; }
}
export function safeReturnTo(value?: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !/[\\\\\r\n]/.test(value) && !value.startsWith("/api/auth/") ? value : "/issues";
}
export function assertSameOrigin(request: Request) {
  if (request.headers.get("origin") !== portalOrigin()) throw new Error("Invalid request origin");
}
