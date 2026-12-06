import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getSitemapProfiles } from "@/lib/api/public";
import { publicBaseUrl, sitemapFor } from "@/lib/seo";
import { DOMAIN_TENANT_HEADER } from "@/lib/tenant-domains";

// Per request: a business's own domain gets a sitemap of its own address only.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  const tenant = h.get(DOMAIN_TENANT_HEADER);
  const base = publicBaseUrl(h.get("x-forwarded-host") ?? h.get("host"), tenant);
  return sitemapFor(base, tenant ? [] : await getSitemapProfiles());
}
