/** Only real same-origin source-ticket routes can leave the agent frame. */
export function feedbackPortalTicketPath(
  href: string,
  hostOrigin: string,
): string | null {
  try {
    const origin = new URL(hostOrigin).origin;
    const url = new URL(href, origin);
    if (
      url.origin !== origin ||
      url.search ||
      url.hash ||
      !/^\/issues\/[A-Za-z0-9_-]+$/.test(url.pathname) ||
      url.pathname === "/issues/new"
    )
      return null;
    return url.pathname;
  } catch {
    return null;
  }
}
