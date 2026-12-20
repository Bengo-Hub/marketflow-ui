/** Public URLs used across the app. NEXT_PUBLIC_* values are baked in at build time. */

export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://marketflow.codevertexafrica.com").replace(/\/$/, "");

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "https://marketflowapi.codevertexafrica.com").replace(/\/$/, "");

/** marketflow-ai (chat, creative, media). */
export const AI_API_URL = (process.env.NEXT_PUBLIC_AI_API_URL || "https://marketflowai.codevertexafrica.com").replace(/\/$/, "");

/** auth-api (SSO): tenant identity, branding and custom domain lookups. */
export const AUTH_API_URL = (
  process.env.NEXT_PUBLIC_AUTH_API_URL ||
  process.env.NEXT_PUBLIC_SSO_URL ||
  "https://sso.codevertexafrica.com"
).replace(/\/$/, "");

/** The accounts site (sign up, profile). Derived from the SSO host when not set. */
export const ACCOUNTS_URL = (
  process.env.NEXT_PUBLIC_AUTH_UI_URL ||
  (process.env.NEXT_PUBLIC_SSO_URL || "https://sso.codevertexafrica.com").replace("://sso.", "://accounts.")
).replace(/\/$/, "");

/** The Google Cloud project holding MarketFlow's Google OAuth clients and the Business Profile approval. */
export const GOOGLE_CLOUD_PROJECT = process.env.NEXT_PUBLIC_GOOGLE_CLOUD_PROJECT || "marketflow-os";

/** A Google Cloud console page opened on MarketFlow's own project. */
export const googleConsole = (path: string) =>
  `https://console.cloud.google.com/${path.replace(/^\//, "")}${path.includes("?") ? "&" : "?"}project=${encodeURIComponent(GOOGLE_CLOUD_PROJECT)}`;

/** The Codevertex ordering storefront; a tenant's store lives at /{slug} unless it has its own domain. */
export const ORDERING_URL = (process.env.NEXT_PUBLIC_ORDERING_UI_URL || "https://ordering.codevertexafrica.com").replace(/\/$/, "");

/** Plans and billing site. */
export const PRICING_URL = (process.env.NEXT_PUBLIC_SUBSCRIPTIONS_UI_URL || "https://pricing.codevertexafrica.com").replace(/\/$/, "");

/**
 * Where every plan, upgrade and payment link goes (owner, 2026-11-28): the subscriptions billing
 * page, which holds plan changes, add-ons, invoices and payment methods in one place. Optional
 * service and plan are passed on for the page to preselect.
 */
export const BILLING_URL = `${PRICING_URL}/billing`;

export function billingHref(opts: { service?: string; plan?: string } = {}): string {
  const q = new URLSearchParams();
  if (opts.service) q.set("service", opts.service);
  if (opts.plan) q.set("plan", opts.plan);
  const qs = q.toString();
  return qs ? `${BILLING_URL}?${qs}` : BILLING_URL;
}

export function publicProfileUrl(slug: string): string {
  return `${APP_URL}/p/${encodeURIComponent(slug)}`;
}

/** The business's testimonial link, where customers share their experience for review. */
export function testimonialLinkUrl(slug: string): string {
  return `${APP_URL}/t/${encodeURIComponent(slug)}`;
}

export function funnelUrl(slug: string): string {
  return `${APP_URL}/f/${encodeURIComponent(slug)}`;
}

/**
 * An ad's lead page with UTM tags, so each lead shows which ad and channel brought it. The page
 * forwards utm_* with the lead.
 */
export function adLeadUrl(slug: string, briefId: string, source: string, medium: "paid" | "social"): string {
  const q = new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: `ad-${briefId.slice(0, 8)}` });
  return `${funnelUrl(slug)}?${q}`;
}

/**
 * Where an ad sends people (owner, 2026-11-29): a Forever distributor's own /p page, which carries
 * their distributor id, never an extra funnel; any other business's ad lead page. Both get the UTM
 * tags. Undefined when the ad has no lead page yet.
 */
export function adLandingUrl(opts: {
  /** The tenant's slug when it is a Forever (FLP) tenant. */
  flpSlug?: string | null;
  funnelSlug?: string | null;
  briefId: string;
  source: string;
  medium: "paid" | "social";
}): string | undefined {
  const { flpSlug, funnelSlug, briefId, source, medium } = opts;
  if (flpSlug) {
    const q = new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: `ad-${briefId.slice(0, 8)}` });
    return `${publicProfileUrl(flpSlug)}?${q}`;
  }
  return funnelSlug ? adLeadUrl(funnelSlug, briefId, source, medium) : undefined;
}

export function shortLinkUrl(code: string): string {
  return `${APP_URL}/s/${encodeURIComponent(code)}`;
}


/** The head office (HQ branch) on the accounts site: its address is the one the ads use first. */
export const HQ_ADDRESS_URL = `${ACCOUNTS_URL}/dashboard/my-tenant?tab=branches`;
