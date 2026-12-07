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
  const page = (prefix: string, priority: number) => (p: { slug: string; updated_at: string }) => ({
    url: `${base}/${prefix}/${encodeURIComponent(p.slug)}`,
    lastModified: new Date(p.updated_at),
    changeFrequency: "weekly" as const,
    priority,
  });
  // One sitemap file holds at most 50,000 addresses; profiles come first, then the newest funnels.
  return [home, ...profiles.map(page("p", 0.7)), ...funnels.map(page("f", 0.6))].slice(0, 50000);
}
