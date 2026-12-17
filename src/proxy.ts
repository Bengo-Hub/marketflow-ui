import { NextResponse, type NextRequest } from "next/server";
import { AB_COOKIE, AB_HEADER, newBucket, parseBucket } from "@/lib/funnel-ab";
import { DOMAIN_TENANT_HEADER, isTenantDomain, isTenantDomainPath, normaliseHost, resolveTenantHost, tenantRewritePath } from "@/lib/tenant-domains";
import { isIndexablePath, trailingSlashTarget } from "@/lib/seo";
import { APP_URL, AUTH_API_URL } from "@/lib/urls";

const APP_HOST = new URL(APP_URL).host;

/**
 * Four jobs (the last, at the end: workspace pages on the app's host get X-Robots-Tag noindex):
 * - A trailing slash is dropped with a redirect, except on a public page (next.config.ts turns
 *   Next's own redirect off).
 * - A business's own domain (SSO Domains screen, Pro plan and up): "/" serves its public page,
 *   and the tenant goes to the pages in a header so they refuse any other tenant's slug there.
 *   Only public paths are served there, and a host auth-api does not vouch for goes to the app.
 * - Funnel A/B testing (Sprint 7 #53): each funnel visitor gets one stable bucket (0-99) in a
 *   cookie, handed to the page in a header so the first visit already renders the right version.
 */
export async function proxy(request: NextRequest) {
  const bare = trailingSlashTarget(request.nextUrl.pathname);
  if (bare) {
    // A plain URL: a cloned nextUrl remembers the slash and puts it back, a redirect loop.
    const to = new URL(request.nextUrl.href);
    to.pathname = bare;
    return NextResponse.redirect(to, 308);
  }

  const headers = new Headers(request.headers);
  // Only this proxy may say which tenant a domain belongs to.
  headers.delete(DOMAIN_TENANT_HEADER);

  const host = normaliseHost(request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  let rewrite: URL | null = null;
  if (isTenantDomain(host, APP_HOST)) {
    const slug = await resolveTenantHost(host, AUTH_API_URL);
    // Fail closed: a host auth-api does not vouch for (unknown, removed, paused or not yet
    // verified), and any non-public path on a verified one, goes to the app's own host instead of
    // being served here, so a domain never shows another tenant's pages or the app itself.
    if (!slug || !isTenantDomainPath(request.nextUrl.pathname)) {
      // Set the path on the app URL instead of parsing it against it, so a path such as
      // "//other.example" can never turn into another host.
      const away = new URL(APP_URL);
      away.pathname = request.nextUrl.pathname;
      away.search = request.nextUrl.search;
      return NextResponse.redirect(away, 307);
    }
    headers.set(DOMAIN_TENANT_HEADER, slug);
    const target = tenantRewritePath(request.nextUrl.pathname, slug);
    if (target) {
      rewrite = request.nextUrl.clone();
      rewrite.pathname = target;
    }
  }

  const isFunnel = request.nextUrl.pathname.startsWith("/f/");
  const existing = isFunnel ? parseBucket(request.cookies.get(AB_COOKIE)?.value) : null;
  if (isFunnel) headers.set(AB_HEADER, String(existing ?? newBucket()));

  const response = rewrite ? NextResponse.rewrite(rewrite, { request: { headers } }) : NextResponse.next({ request: { headers } });
  if (isFunnel && existing === null) {
    response.cookies.set(AB_COOKIE, headers.get(AB_HEADER)!, { path: "/f", maxAge: 60 * 60 * 24 * 90, sameSite: "lax", secure: true, httpOnly: true });
  }
  // On the app's own host only the home page and public pages may be indexed. A business's domain
  // serves public pages only, and those that must stay out of search say so themselves.
  if (!headers.has(DOMAIN_TENANT_HEADER) && !isIndexablePath(request.nextUrl.pathname)) {
    response.headers.set("X-Robots-Tag", "noindex");
  }
  return response;
}

export const config = {
  // Skip Next internals and API routes up front; static files are filtered in tenantRewritePath.
  matcher: ["/((?!_next/|api/).*)"],
};
