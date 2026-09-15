export const portalBrand = process.env.NEXT_PUBLIC_PORTAL_NAME?.trim() || "Feedback Portal";
function optionalLink(value?: string) {
  try { const url = new URL(value || ""); return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null; } catch { return null; }
}
export const portalHomeUrl = optionalLink(process.env.NEXT_PUBLIC_PLATFORM_URL);
export const portalSupportUrl = optionalLink(process.env.NEXT_PUBLIC_SUPPORT_URL);
