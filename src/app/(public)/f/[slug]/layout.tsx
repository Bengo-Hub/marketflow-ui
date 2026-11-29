import { headers } from "next/headers";
import { TenantFrame } from "@/components/public-profile/tenant-frame";
import { DOMAIN_TENANT_HEADER, domainAllows } from "@/lib/tenant-domains";
import { loadFunnel } from "./funnel-data";

/**
 * The funnel page's own frame, shared with the booking page (TenantFrame): a top bar with the
 * business name, website, WhatsApp and booking, a footer with its contacts and the legal links,
 * and the business's own assistant. Everything wears the funnel's brand colour.
 */
export default async function FunnelLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await loadFunnel(slug);
  // The page answers "not found" for these; the frame stays out of the way.
  if (!data || !domainAllows((await headers()).get(DOMAIN_TENANT_HEADER), data.funnel.tenant_slug)) return <>{children}</>;
  return <TenantFrame b={data.business}>{children}</TenantFrame>;
}
