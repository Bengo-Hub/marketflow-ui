import { cache } from "react";
import { safeUrl, whatsAppLink } from "@/components/public-profile/links";
import { getAuthTenantPublic, getPublicFunnel, getPublicProfile, getTenantBrandColor, type PublicProfile } from "@/lib/api/public";
import { resolvePublicLink } from "@/lib/public-link";
import { publicProfileUrl } from "@/lib/urls";
import type { PublicFunnel } from "./types";

/** What the funnel layout and page know about the business behind a funnel. */
export interface FunnelBusiness {
  slug: string;
  name: string;
  logo: string | null;
  isFLP: boolean;
  /** The brand colour: the funnel's own, else the profile's, else the tenant's SSO colour. */
  color: string | null;
  /** The business website (Forever tenants: their /p page), only when there is one. */
  website: { href: string; label: string } | null;
  /** The /book page, unless booking is switched off on the profile. */
  bookHref: string | null;
  whatsappNumber: string | null;
  whatsappHref: string | null;
  email: string | null;
  phone: string | null;
  whiteLabel: boolean;
  profile: PublicProfile | null;
}

/**
 * The funnel and its business, read once per request and shared by the layout and the page
 * (React cache; the fetches are cached by Next as well).
 */
export const loadFunnel = cache(async (slug: string): Promise<{ funnel: PublicFunnel; business: FunnelBusiness } | null> => {
  const funnel = await getPublicFunnel<PublicFunnel>(slug);
  if (!funnel) return null;
  const tenant = funnel.tenant_slug;
  const [profile, auth, accountColor] = await Promise.all([getPublicProfile(tenant), getAuthTenantPublic(tenant), getTenantBrandColor(tenant)]);
  const m = profile?.metadata ?? {};
  const isFLP = profile?.business_type === "flp";
  const name = profile?.name || tenant;

  // The website link follows the one public-link rule; a website on the profile wins for others,
  // and the Codevertex storefront fallback is left out (a funnel only links a real site).
  let website: FunnelBusiness["website"] = null;
  if (isFLP) website = { href: publicProfileUrl(tenant), label: "My page" };
  else {
    const own = safeUrl(m.socials?.website);
    if (own && !own.startsWith("/")) website = { href: own, label: "Website" };
    else {
      const link = resolvePublicLink({ slug: tenant, businessType: profile?.business_type, auth, hasOrdering: false });
      if (link) website = { href: link.href, label: link.label };
    }
  }

  const whatsappHref = whatsAppLink(profile?.whatsapp_number, `Hi ${name}, I saw your page and I'm interested.`);
  const email = typeof m.contact_email === "string" && m.contact_email.includes("@") ? m.contact_email : null;
  const phone = (auth?.contact_phone ?? "").replace(/[^0-9+ ]/g, "").trim() || null;

  return {
    funnel,
    business: {
      slug: tenant,
      name,
      logo: safeUrl(m.logo_url),
      isFLP,
      color: funnel.brand_color || m.brand_primary_color || accountColor,
      website,
      bookHref: profile && m.booking_enabled !== false ? `/book/${encodeURIComponent(tenant)}` : null,
      whatsappNumber: whatsappHref ? (profile?.whatsapp_number ?? null) : null,
      whatsappHref,
      email,
      phone,
      whiteLabel: !!profile?.white_label,
      profile,
    },
  };
});
