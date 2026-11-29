import { apiClient } from "./client";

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
  objective?: string;
  currency?: string;
  daily_budget?: number;
  impressions: number;
  clicks: number;
  conversions: number;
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

export const AD_STATUSES = ["active", "in_review", "not_delivering", "paused", "draft", "completed", "failed", "removed"] as const;
export const AD_DAYS = [7, 14, 30, 90] as const;
export const PLATFORM_LABEL: Record<string, string> = { google: "Google Ads", meta: "Meta", tiktok: "TikTok", marketflow: "MarketFlow" };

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
};

/** The detail route of a row: the live page for a platform campaign, MarketFlow's own otherwise. */
export function rowHref(orgSlug: string, r: AdCampaignRow): string | null {
  if (r.platform !== "marketflow" && r.account_id && r.external_id && !r.key.startsWith("marketflow:")) {
    return `/${orgSlug}/campaigns/live/${r.platform}/${r.account_id}/${encodeURIComponent(r.external_id)}`;
  }
  return r.campaign_id ? `/${orgSlug}/campaigns/${r.campaign_id}` : null;
}
