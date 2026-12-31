/**
 * Where a visit came from: the utm_* tags and ad click ids on the page's address. Posts, short
 * links and Forever distributors' ads land on /p and /f pages with them, and the page passes them
 * on with its events, leads and bookings. A utm tag is cut at 256 characters. A click id counts only
 * whole, so one longer than marketflow-api keeps (1024) is left out.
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

const MAX_TAG = 256;
const MAX_CLICK_ID = 1024;

/** The non-empty attribution values of a query string ("?a=b" or "a=b"). */
export function visitAttribution(search: string): Record<string, string> {
  const params = new URLSearchParams(search);
  const out: Record<string, string> = {};
  for (const k of ATTRIBUTION_KEYS) {
    const v = params.get(k)?.trim();
    if (!v) continue;
    if (k.startsWith("utm_")) out[k] = v.slice(0, MAX_TAG);
    else if (v.length <= MAX_CLICK_ID) out[k] = v;
  }
  return out;
}

/** The current page's attribution; empty outside the browser. */
export function currentAttribution(): Record<string, string> {
  return typeof window === "undefined" ? {} : visitAttribution(window.location.search);
}
