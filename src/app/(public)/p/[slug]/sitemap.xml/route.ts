import { headers } from "next/headers";
import { getSitemapProfiles } from "@/lib/api/public";
import { profileSitemapXml } from "@/lib/seo";
import { DOMAIN_TENANT_HEADER } from "@/lib/tenant-domains";
import { APP_URL } from "@/lib/urls";

/**
 * /p/{slug}/sitemap.xml: one business's public page, for a business that verified only its own page
 * in Search Console (Google refuses a sitemap outside the verified folder). It covers the pages the
 * main sitemap lists. A business's own domain has its sitemap at /sitemap.xml instead.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const onOwnDomain = (await headers()).has(DOMAIN_TENANT_HEADER);
  const profile = onOwnDomain ? undefined : (await getSitemapProfiles()).find((p) => p.slug === slug);
  if (!profile) return new Response("Not found", { status: 404 });
  return new Response(profileSitemapXml(APP_URL, profile), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900" },
  });
}
