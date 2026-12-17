import type { MetadataRoute } from "next";
import { normaliseHost } from "@/lib/tenant-domains";
import { APP_URL } from "@/lib/urls";

/**
 * Search engine helpers shared by robots.ts, sitemap.ts and the public pages. Pure functions: the
 * callers read the request headers and pass them in.
 */

export const SITE_NAME = "MarketFlow";

/** JSON for a <script type="application/ld+json">, with "<" escaped so user text cannot close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/**
 * The address a public page is served on. On a business's own domain (the proxy set the tenant
 * header) it is that domain, so its pages are indexed under the business's address and not under
 * MarketFlow's. Anywhere else it is the app's own address.
 */
export function publicBaseUrl(host: string | null | undefined, domainTenant: string | null | undefined): string {
  const h = normaliseHost(host);
  return domainTenant && h ? `https://${h}` : APP_URL;
}

/**
 * Paths crawlers may read on the app's own host: the home page and the public pages. Booking,
 * testimonial, short link and veto pages stay crawlable so their own noindex is seen; the
 * workspace, sign-in, platform and API paths are not for search at all.
 */
export const APP_DISALLOW = ["/api/", "/auth/", "/platform", "/403", "/join", "/veto/"];

/**
 * Whether search engines may index a page at `pathname` on the app's own host: the home page and
 * the public pages (profile, funnels). The proxy sends `X-Robots-Tag: noindex` for everything
 * else, so workspace pages under /{org} never show in search even when a link to one leaks.
 */
export function isIndexablePath(pathname: string): boolean {
  if (pathname === "/" || pathname === "") return true;
  // Files (images, robots.txt, sitemap.xml, the manifest) keep their normal handling.
  if (/\.[a-z0-9]+$/i.test(pathname.split("/").pop() ?? "")) return true;
  return /^\/(p|f)\/[^/]+\/?$/.test(pathname);
}

/**
 * The main address of a business's public page on the app's host. It ends in a slash because a
 * Search Console property for one page is always the folder `/p/{slug}/`, and Google counts only
 * addresses under it. The page also answers without the slash, for links already shared.
 */
export function profilePageUrl(base: string, slug: string): string {
  return `${base}/p/${encodeURIComponent(slug)}/`;
}

/**
 * Where a path with a trailing slash is sent, or null to serve it as it is. Pages live without the
 * slash, except the public page (see profilePageUrl). Repeated leading slashes are dropped, so the
 * target can never be read as another host.
 */
export function trailingSlashTarget(pathname: string): string | null {
  if (pathname === "/" || !pathname.endsWith("/") || /^\/p\/[^/]+\/$/.test(pathname)) return null;
  return `/${pathname.replace(/^\/+|\/+$/g, "")}`;
}

/** The sitemap of one public page, served inside its own folder so its property may submit it. */
export function profileSitemapXml(base: string, profile: { slug: string; updated_at: string }): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url>
<loc>${profilePageUrl(base, profile.slug)}</loc>
<lastmod>${new Date(profile.updated_at).toISOString()}</lastmod>
</url>
</urlset>
`;
}

/** robots.txt for a request on `base`; a business's domain only ever serves its public pages. */
export function robotsFor(base: string, onTenantDomain: boolean): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: onTenantDomain ? ["/api/"] : APP_DISALLOW }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}

/**
 * The sitemap for a request on `base`. On a business's domain that is its own page at "/"; on the
 * app's host it is the MarketFlow home page plus every business's public page. The home page has
 * no lastModified: a date that changes on every request teaches crawlers to ignore it.
 */
export function sitemapFor(
  base: string,
  profiles: { slug: string; updated_at: string }[] = [],
  funnels: { slug: string; updated_at: string }[] = [],
): MetadataRoute.Sitemap {
  const home: MetadataRoute.Sitemap[number] = { url: `${base}/`, changeFrequency: "weekly", priority: 1 };
  const page = (address: (slug: string) => string, priority: number) => (p: { slug: string; updated_at: string }) => ({
    url: address(p.slug),
    lastModified: new Date(p.updated_at),
    changeFrequency: "weekly" as const,
    priority,
  });
  // One sitemap file holds at most 50,000 addresses; profiles come first, then the newest funnels.
  return [home, ...profiles.map(page((s) => profilePageUrl(base, s), 0.7)), ...funnels.map(page((s) => `${base}/f/${encodeURIComponent(s)}`, 0.6))].slice(0, 50000);
}
