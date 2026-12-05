import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { publicBaseUrl, robotsFor } from "@/lib/seo";
import { DOMAIN_TENANT_HEADER } from "@/lib/tenant-domains";

// Per request: the same app answers on MarketFlow's host and on businesses' own domains.
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const h = await headers();
  const tenant = h.get(DOMAIN_TENANT_HEADER);
  return robotsFor(publicBaseUrl(h.get("x-forwarded-host") ?? h.get("host"), tenant), Boolean(tenant));
}
