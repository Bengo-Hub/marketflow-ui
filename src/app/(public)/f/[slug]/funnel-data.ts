import { cache } from "react";
import { loadPublicBusiness, type PublicBusiness } from "@/components/public-profile/public-business";
import { getPublicFunnel } from "@/lib/api/public";
import type { PublicFunnel } from "./types";

/** What the funnel layout and page know about the business behind a funnel. */
export type FunnelBusiness = PublicBusiness;

/**
 * The funnel and its business, read once per request and shared by the layout and the page
 * (React cache; the fetches are cached by Next as well). The funnel's own brand colour wins over
 * the profile's.
 */
export const loadFunnel = cache(async (slug: string): Promise<{ funnel: PublicFunnel; business: FunnelBusiness } | null> => {
  const funnel = await getPublicFunnel<PublicFunnel>(slug);
  if (!funnel) return null;
  const business = await loadPublicBusiness(funnel.tenant_slug);
  return { funnel, business: { ...business, color: funnel.brand_color || business.color } };
});
