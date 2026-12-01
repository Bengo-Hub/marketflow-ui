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

/**
 * The public pages never send a signed-in visitor away (owner 2026-12-01): they stay on the page
 * and the header offers "Go to workspace". This reads the saved session (the auth store's
 * localStorage entry, "marketflow-auth") without starting the store, and answers with the
 * workspace link when the visitor looks signed in, or null. A stale entry only costs one hop: the
 * workspace layout checks the session properly and asks for a sign-in when it has expired.
 */
export function savedWorkspaceHref(raw: string | null, now = Date.now()): string | null {
  if (!raw) return null;
  try {
    type Saved = {
      user?: { preferredSlug?: string; tenantSlug?: string } | null;
      isAuthenticated?: boolean;
      session?: { accessToken?: string; refreshToken?: string; expiresAt?: string } | null;
    };
    const st = (JSON.parse(raw) as { state?: Saved }).state;
    if (!st?.isAuthenticated || !st.user) return null;
    // The token mode keeps the session; one that has expired with nothing to refresh it is over.
    const s = st.session;
    if (s && !s.refreshToken && s.expiresAt && new Date(s.expiresAt).getTime() <= now) return null;
    const href = landingAfterSignIn(st.user);
    return href === "/" ? null : href;
  } catch {
    return null;
  }
}
