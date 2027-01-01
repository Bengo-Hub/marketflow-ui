import { apiClient } from "./client";
import type { PlatformAnswer, RemedyLink } from "./ads";

/** Why a campaign is stuck or limited, in plain words (marketflow-api adcampaigns.Fix). */
export interface CampaignFix {
  code: string;
  /** blocking (it does not run), limiting (it runs less) or info. */
  severity: "blocking" | "limiting" | "info" | string;
  title: string;
  fix: string;
  /** The exact Google Ads page the fix is done on, in this account (opens in a new tab). */
  link?: string;
  link_label?: string;
  /** What the owner does, in order, and the pages they do it on (a failed launch). */
  steps?: string[];
  links?: RemedyLink[];
  /** The platform's own answer behind it, when there is one. */
  said?: PlatformAnswer;
}

/** One campaign on the unified list (marketflow-api adcampaigns.Row). */
export interface AdCampaignRow {
  key: string;
  platform: "google" | "meta" | "tiktok" | "marketflow";
  account_id?: string;
  account_name?: string;
  external_id?: string;
  campaign_id?: string;
  made_in_marketflow: boolean;
  name: string;
  status: string;
  platform_status?: string;
  status_reasons?: string[];
  /** The platform's own reason codes, and for each what it means and what to do. */
  status_codes?: string[];
  fixes?: CampaignFix[];
  objective?: string;
  currency?: string;
  daily_budget?: number;
  impressions: number;
  clicks: number;
  conversions: number;
  /** What the conversions are ("WhatsApp chats"), for an ad MarketFlow launched. */
  results_are?: string;
  spend: number;
  leads: number;
  start_date?: string;
  end_date?: string;
  /** The platform's owner console for this campaign. */
  manage_url?: string;
  /** The public page anyone can see (ad library, transparency centre), safe to share. */
  view_url?: string;
  can_toggle: boolean;
}

export interface AdCampaignSource {
  platform: string;
  account_id: string;
  account_name: string;
  read_at: string;
  error?: string;
}

export interface AdCampaignList {
  data: AdCampaignRow[];
  sources: AdCampaignSource[];
  platforms?: string[];
  cache_minutes: number;
  days: number;
}

export interface AdCampaignDay {
  date: string;
  impressions: number;
  clicks: number;
  conversions: number;
  spend: number;
}

export interface AdCampaignDetail {
  row: AdCampaignRow;
  days: AdCampaignDay[];
  source: AdCampaignSource;
}

/** The status code of a boost MarketFlow is still setting up: its row changes by itself. */
export const LAUNCH_RUNNING = "LAUNCH_RUNNING";
/** results_are of an ad that opens WhatsApp (marketflow-api adsmanager.ResultName). */
export const CHATS = "WhatsApp chats";

/**
 * What the reasons below a campaign's name are: an ad that runs says so first, and only one that
 * stands still asks why (owner, 2027-01-01: a running ad read "Why it is not running fully").
 */
export function fixesHeading(status: string, fixes: CampaignFix[]): string {
  const has = (severity: string) => fixes.some((f) => f.severity === severity);
  if (has("blocking")) return "Why it is not running, and what to do";
  if (status === "in_review") return "What happens now";
  if (status === "active") return has("limiting") ? "It is running, but this holds it back" : "It is running";
  return "Why it is not running, and what to do";
}
/** A campaign the owner deleted and the platform has not removed yet; MarketFlow keeps asking. */
export const AD_DELETING = "deleting";
export const AD_STATUSES = ["active", "in_review", "not_delivering", "paused", "draft", "completed", "failed", AD_DELETING, "removed"] as const;
export const AD_DAYS = [7, 14, 30, 90] as const;
export const PLATFORM_LABEL: Record<string, string> = { google: "Google Ads", meta: "Meta", tiktok: "TikTok", marketflow: "MarketFlow" };

/**
 * What ending or deleting a campaign did. kept is true when the platform still has it; message says
 * so with the platform's own reason. asked says MarketFlow goes on asking for the delete itself.
 */
export interface EndResult {
  status: string;
  kept?: boolean;
  asked?: boolean;
  paused_instead?: boolean;
  message?: string;
  reason?: string;
}

export const adCampaignsApi = {
  list: (days: number, refresh = false) =>
    apiClient.get<AdCampaignList>("/api/v1/ads/campaigns", { params: { days, refresh: refresh ? 1 : undefined } }).then((r) => r.data),
  get: (platform: string, account: string, external: string, days: number) =>
    apiClient
      .get<AdCampaignDetail>(`/api/v1/ads/campaigns/${platform}/${account}/${encodeURIComponent(external)}`, { params: { days } })
      .then((r) => r.data),
  setActive: (platform: string, account: string, external: string, active: boolean) =>
    apiClient
      .post(`/api/v1/ads/campaigns/${platform}/${account}/${encodeURIComponent(external)}/${active ? "resume" : "pause"}`)
      .then((r) => r.data),
  /** Ends the campaign for good on its platform (admins; audit logged; no undo on any platform). */
  end: (platform: string, account: string, external: string, name: string) =>
    apiClient
      .post<EndResult>(`/api/v1/ads/campaigns/${platform}/${account}/${encodeURIComponent(external)}/end`, { name })
      .then((r) => r.data),
  /** Deletes the campaign on its platform and MarketFlow's record of it; its leads stay (admins; no undo). */
  remove: (platform: string, account: string, external: string, name: string) =>
    apiClient
      .post<EndResult>(`/api/v1/ads/campaigns/${platform}/${account}/${encodeURIComponent(external)}/end`, { name, delete: true })
      .then((r) => r.data),
};

export interface AdCampaignFilters {
  platform?: string;
  status?: string;
  /** Every word must appear in the name, account name or objective. */
  q?: string;
  /** "yes" keeps campaigns made in MarketFlow, "no" the ones made elsewhere. */
  made?: string;
}

/**
 * The rows that match every set filter; an empty or "all" filter matches everything, except that a
 * campaign being deleted shows only under its own status.
 */
export function filterAdCampaigns(rows: AdCampaignRow[], f: AdCampaignFilters): AdCampaignRow[] {
  const words = (f.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (f.platform && f.platform !== "all" && r.platform !== f.platform) return false;
    if (f.status && f.status !== "all" ? r.status !== f.status : r.status === AD_DELETING) return false;
    if (f.made === "yes" && !r.made_in_marketflow) return false;
    if (f.made === "no" && r.made_in_marketflow) return false;
    if (words.length) {
      const hay = `${r.name} ${r.account_name ?? ""} ${r.objective ?? ""}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/**
 * One page of the merged list. The API merges the ad accounts' campaigns with MarketFlow's and
 * caches the result, so it returns them whole; the page filters, sorts and pages them here.
 */
export function pageAdCampaigns(
  rows: AdCampaignRow[],
  f: AdCampaignFilters,
  sort: { key: string; dir: "asc" | "desc" } | null,
  page: number,
  limit: number,
): { data: AdCampaignRow[]; total: number; page: number } {
  const matched = filterAdCampaigns(rows, f);
  if (sort) {
    const sign = sort.dir === "asc" ? 1 : -1;
    const val = (r: AdCampaignRow): string | number => {
      const v = (r as unknown as Record<string, unknown>)[sort.key];
      return typeof v === "number" ? v : String(v ?? "").toLowerCase();
    };
    matched.sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return sign * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y)));
    });
  }
  const pages = Math.max(1, Math.ceil(matched.length / Math.max(1, limit)));
  const p = Math.min(Math.max(1, page), pages);
  return { data: matched.slice((p - 1) * limit, p * limit), total: matched.length, page: p };
}

/** The detail route of a row: the live page for a platform campaign, MarketFlow's own otherwise. */
export function rowHref(orgSlug: string, r: AdCampaignRow): string | null {
  if (r.platform !== "marketflow" && r.account_id && r.external_id && !r.key.startsWith("marketflow:")) {
    return `/${orgSlug}/campaigns/live/${r.platform}/${r.account_id}/${encodeURIComponent(r.external_id)}`;
  }
  return r.campaign_id ? `/${orgSlug}/campaigns/${r.campaign_id}` : null;
}
