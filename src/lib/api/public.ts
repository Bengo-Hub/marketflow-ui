/**
 * Unauthenticated marketflow-api calls for the public pages (/p, /f, booking, lead forms). These
 * use fetch, not the axios apiClient, because apiClient attaches the signed-in user's token and
 * tenant headers, which must never travel with a visitor's request.
 */
import { API_URL, AUTH_API_URL } from "@/lib/urls";
import { currentAttribution } from "@/lib/visit-attribution";

export interface Offering {
  name: string;
  description?: string;
  image_url?: string;
  url?: string;
  /** The business's own price, else today's in its Forever shop (marketflow-api shop.Priced). */
  price_label?: string;
  /** The Forever shop has run out of it. */
  out_of_stock?: boolean;
  flp_item_code?: string;
  cc?: string;
  hidden?: boolean;
}

export interface Socials {
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  website?: string;
  linkedin?: string;
}

/** The allow-listed public metadata keys (marketflow-api tenant.PublicMetadataKeys). */
export interface PublicMetadata {
  tagline?: string;
  bio?: string;
  story?: string;
  video_url?: string;
  logo_url?: string;
  cover_url?: string;
  opportunity_text?: string;
  socials?: Socials;
  offerings?: Offering[];
  booking_enabled?: boolean;
  brand_primary_color?: string;
  contact_email?: string;
}

export interface PublicProfile {
  name: string;
  slug: string;
  business_type?: string;
  country?: string;
  whatsapp_number?: string;
  fbo_distrib_id?: string;
  flp_store_code?: string;
  flp_language?: string;
  metadata?: PublicMetadata;
  /** The plan includes white label (Business): the public pages hide "Powered by Codevertex". */
  white_label?: boolean;
  /** Who the chat assistant speaks as (marketflow-api assistant.For); line follows "I'm". */
  assistant?: Speaker;
}

/** "Herine from Health & Glow"; Vera for a business that names nobody. */
export interface Speaker {
  name: string;
  line: string;
}

export interface Testimonial {
  id: string;
  author_name: string;
  author_role?: string;
  body: string;
  avatar_url?: string;
  rating: number;
}

export interface Slot {
  start: string;
  end: string;
}

const enc = encodeURIComponent;

export async function getPublicProfile(slug: string): Promise<PublicProfile | null> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/profile/${enc(slug)}`, { next: { revalidate: 300 } });
    return r.ok ? ((await r.json()) as PublicProfile) : null;
  } catch {
    return null;
  }
}

export interface SitemapProfile {
  slug: string;
  updated_at: string;
}

/**
 * Every public profile page for the sitemap (active Forever businesses). An error gives an empty
 * list, so the sitemap still serves the home page; a 5 second cap keeps a slow API from stalling it.
 */
export async function getSitemapProfiles(): Promise<SitemapProfile[]> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/sitemap/profiles`, { next: { revalidate: 900 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const body = (await r.json()) as { profiles?: SitemapProfile[] };
    return Array.isArray(body.profiles) ? body.profiles : [];
  } catch {
    return [];
  }
}

/**
 * Every published funnel page (/f/{slug}) of an active business for the sitemap, so the platform's
 * Search Console property covers every tenant's landing pages. Same failure rule as the profiles.
 */
export async function getSitemapFunnels(): Promise<SitemapProfile[]> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/sitemap/funnels`, { next: { revalidate: 900 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return [];
    const body = (await r.json()) as { funnels?: SitemapProfile[] };
    return Array.isArray(body.funnels) ? body.funnels : [];
  } catch {
    return [];
  }
}

/**
 * The platform's IndexNow key (marketflow-api service config seo.indexnow_key), served as
 * /{key}.txt so the IndexNow engines can check it. Null when none is set or the API is down.
 */
export async function getIndexNowKey(): Promise<string | null> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/indexnow-key`, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const body = (await r.json()) as { key?: string };
    return typeof body.key === "string" && body.key ? body.key : null;
  } catch {
    return null;
  }
}

/** The tenant's brand colour from SSO (auth-api owns tenant branding), cached for an hour. */
export async function getTenantBrandColor(slug: string): Promise<string | null> {
  try {
    const r = await fetch(`${AUTH_API_URL}/api/v1/tenants/by-slug/${enc(slug)}`, { next: { revalidate: 3600 } });
    if (!r.ok) return null;
    const t = (await r.json()) as { brand_colors?: { primary?: string }; metadata?: { primary_color?: string } };
    return t.brand_colors?.primary || t.metadata?.primary_color || null;
  } catch {
    return null;
  }
}

/** What auth-api (the owner of tenant identity) publishes about a tenant's own web presence. */
export interface AuthTenantPublic {
  website?: string | null;
  /** The tenant's active custom domain for the ordering storefront, e.g. alphachinamarket.co.ke. */
  storefront_domain?: string | null;
  country?: string | null;
  /** The business phone shown on its public pages (funnel page footer). */
  contact_phone?: string | null;
}

/** The tenant's public web presence from SSO, cached for ten minutes on the server. */
export async function getAuthTenantPublic(slug: string): Promise<AuthTenantPublic | null> {
  try {
    const r = await fetch(`${AUTH_API_URL}/api/v1/tenants/by-slug/${enc(slug)}`, { next: { revalidate: 600 } });
    if (!r.ok) return null;
    const t = (await r.json()) as AuthTenantPublic;
    return {
      website: t.website ?? null,
      storefront_domain: t.storefront_domain ?? null,
      country: t.country ?? null,
      contact_phone: t.contact_phone ?? null,
    };
  } catch {
    return null;
  }
}

export async function getPublicTestimonials(slug: string, limit = 6): Promise<Testimonial[]> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/profile/${enc(slug)}/testimonials?limit=${limit}`, {
      next: { revalidate: 300 },
    });
    if (!r.ok) return [];
    const j = (await r.json()) as { data?: Testimonial[] };
    return j.data ?? [];
  } catch {
    return [];
  }
}

export async function getPublicFunnel<T>(slug: string): Promise<T | null> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/funnels/${enc(slug)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function getAvailability(slug: string, date: string, reason?: string): Promise<{ connected: boolean; slots: Slot[] }> {
  const q = `date=${enc(date)}${reason ? `&reason=${enc(reason)}` : ""}`;
  const r = await fetch(`${API_URL}/api/v1/public/availability/${enc(slug)}?${q}`);
  if (!r.ok) throw new Error(`availability ${r.status}`);
  const body = (await r.json()) as { connected?: boolean; slots?: Slot[] };
  return { connected: body.connected !== false, slots: body.slots ?? [] };
}

/** One thing a visitor can book a call about, set by the business (Settings > Booking). */
export interface BookingReason {
  key: string;
  label: string;
  description?: string;
  duration_minutes: number;
}

export interface BookingOptions {
  reasons: BookingReason[];
  timezone: string;
  duration_minutes: number;
  max_days_ahead: number;
}

export async function getBookingOptions(slug: string): Promise<BookingOptions | null> {
  const r = await fetch(`${API_URL}/api/v1/public/book/${enc(slug)}/options`);
  return r.ok ? ((await r.json()) as BookingOptions) : null;
}

/** The dates in [from, to] (at most 62 days) with at least one free slot for the reason. */
export async function getBookingDays(slug: string, from: string, to: string, reason?: string): Promise<string[]> {
  const q = `from=${enc(from)}&to=${enc(to)}${reason ? `&reason=${enc(reason)}` : ""}`;
  const r = await fetch(`${API_URL}/api/v1/public/book/${enc(slug)}/days?${q}`);
  if (!r.ok) throw new Error(`days ${r.status}`);
  return ((await r.json()) as { days?: string[] }).days ?? [];
}

export class SlotTakenError extends Error {}

export async function createBooking(
  slug: string,
  input: { slot_start: string; name: string; email: string; phone?: string; reason?: string; notes?: string } & Record<string, string | undefined>,
): Promise<{ meeting_url?: string }> {
  const r = await fetch(`${API_URL}/api/v1/public/book/${enc(slug)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (r.status === 409) throw new SlotTakenError("That time was just taken. Pick another time.");
  const body = (await r.json().catch(() => null)) as { meeting_url?: string; error?: string; message?: string } | null;
  if (!r.ok) throw new Error(body?.error || body?.message || "Could not book that time. Try again.");
  return body ?? {};
}

export async function createPublicLead(tenantSlug: string, input: Record<string, unknown>): Promise<void> {
  const r = await fetch(`${API_URL}/api/v1/public/leads/${enc(tenantSlug)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!r.ok) {
    const body = (await r.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new Error(body?.error || body?.message || "Could not send your details. Try again.");
  }
}

/** The post an emailed "Cancel this post" link points at (ad autopilot veto window). */
export interface VetoPost {
  business: string;
  offering: string;
  caption?: string;
  places: string[];
  publish_at?: string;
  state: string;
  can_cancel: boolean;
}

/** Reads the post behind a cancel link; null when the link is not valid. Never cached. */
export async function getVetoPost(token: string): Promise<VetoPost | null> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/autopilot/veto/${enc(token)}`, { cache: "no-store" });
    return r.ok ? ((await r.json()) as VetoPost) : null;
  } catch {
    return null;
  }
}

/** Cancels the post behind a cancel link. A post that already went out is an error with the reason. */
export async function cancelVetoPost(token: string): Promise<{ state: string; message: string }> {
  const r = await fetch(`${API_URL}/api/v1/public/autopilot/veto/${enc(token)}`, { method: "POST" });
  const body = (await r.json().catch(() => null)) as { state?: string; message?: string; error?: string } | null;
  if (!r.ok) throw new Error(body?.error || "Could not cancel the post. Try again.");
  return { state: body?.state ?? "", message: body?.message ?? "Cancelled." };
}

export type ProfileEvent =
  | "page_view"
  | "cta_click"
  | "whatsapp_click"
  | "chat_open"
  | "book_click"
  | "product_click"
  | "testimonial_view";

/** Fire and forget: a lost analytics event must never affect the visitor. */
export function recordProfileEvent(slug: string, eventType: ProfileEvent, metadata?: Record<string, unknown>) {
  try {
    void fetch(`${API_URL}/api/v1/public/profile-events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, event_type: eventType, referrer: document.referrer, metadata: metadata ?? {} }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // ignore
  }
}

/** The first step also carries the ad click that brought the visitor. */
export function recordFunnelStepView(funnelSlug: string, stepIndex: number, variant?: "a" | "b") {
  try {
    const { fbclid, ttclid } = stepIndex === 0 ? currentAttribution() : {};
    void fetch(`${API_URL}/api/v1/public/funnels/${enc(funnelSlug)}/step-view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step_index: stepIndex, variant, fbclid, ttclid }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // ignore
  }
}
