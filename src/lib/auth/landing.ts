/**
 * Where MarketFlow goes after an SSO sign-in or sign-up. Owner 2026-11-30: the person lands on
 * their organisation's dashboard, /{orgSlug}/dashboard, unless the sign-in started on a workspace
 * page (a deep link that asked them to sign in), which they go back to.
 */

/** First path segments of pages outside any workspace: the landing page and the public routes. */
const PUBLIC_SEGMENTS = new Set(["", "auth", "join", "403", "api", "book", "f", "p", "s", "t", "veto", "data-deletion"]);

/** True when a stored return path is a page inside an organisation or the platform console. */
export function returnsToWorkspace(pathname: string): boolean {
  const first = pathname.split("/").filter(Boolean)[0] ?? "";
  return !PUBLIC_SEGMENTS.has(first);
}

/** The dashboard of the organisation the person signed in to, or the landing page without one. */
export function landingAfterSignIn(user: { preferredSlug?: string; tenantSlug?: string } | null | undefined): string {
  const slug = user?.preferredSlug || user?.tenantSlug || "";
  return slug ? `/${slug}/dashboard` : "/";
}
