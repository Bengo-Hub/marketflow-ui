/**
 * Where a visit came from: the utm_* tags and ad click ids on the page's address. Posts, short
 * links and Forever distributors' ads land on /p and /f pages with them, and the page passes them
 * on with its events, leads and bookings (marketflow-api keeps them, each capped at 256).
 */
export const ATTRIBUTION_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
  "gclid",
  "wbraid",
  "gbraid",
  "ttclid",
] as const;

const MAX_LEN = 256;

/** The non-empty attribution values of a query string ("?a=b" or "a=b"). */
export function visitAttribution(search: string): Record<string, string> {
  const params = new URLSearchParams(search);
  const out: Record<string, string> = {};
  for (const k of ATTRIBUTION_KEYS) {
    const v = params.get(k)?.trim();
    if (v) out[k] = v.slice(0, MAX_LEN);
  }
  return out;
}

/** The current page's attribution; empty outside the browser. */
export function currentAttribution(): Record<string, string> {
  return typeof window === "undefined" ? {} : visitAttribution(window.location.search);
}
