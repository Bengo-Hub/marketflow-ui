import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { publicBaseUrl, sitemapFor } from "@/lib/seo";
import { DOMAIN_TENANT_HEADER } from "@/lib/tenant-domains";

// Per request: a business's own domain gets a sitemap of its own address.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const h = await headers();
  return sitemapFor(publicBaseUrl(h.get("x-forwarded-host") ?? h.get("host"), h.get(DOMAIN_TENANT_HEADER)));
}
