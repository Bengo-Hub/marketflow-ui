import { apiClient } from "./client";
import { LIST_PAGE_SIZE, cleanFilters, type Paginated } from "./types";

export const CAMPAIGN_STATUSES = ["draft", "active", "paused", "completed", "failed"] as const;
export const CAMPAIGN_TYPES = ["lead_gen", "retargeting", "recruitment", "re_engagement"] as const;
export const CAMPAIGN_PLATFORMS = ["meta", "google", "manual"] as const;
export const CAMPAIGN_CHANNELS = ["email", "sms", "whatsapp"] as const;

/** A campaign (marketflow-api ent.Campaign). */
export interface Campaign {
  id: string;
  name: string;
  scope?: string;
  campaign_type?: string;
  platform: string;
  status: string;
  channel?: string;
  meta_campaign_id?: string | null;
  /** Set on a paid boost: the client's own ad account it runs on. */
  connected_account_id?: string | null;
  budget_daily?: number | null;
  budget_total?: number | null;
  currency?: string | null;
  funnel_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  metrics?: Record<string, number> | null;
  /** A boost keeps its Meta launch state under metadata.launch (marketflow-api adsmanager). */
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

/**
 * A campaign that runs on an ad platform (a boost on a connected ad account, or one carrying a
 * Meta id) is paused and resumed through the ads routes, which change it on the platform too; the
 * plain campaign routes refuse it (409) because a local-only pause would leave it spending.
 */
export function runsOnAdPlatform(c: Pick<Campaign, "connected_account_id" | "meta_campaign_id"> | undefined): boolean {
  return Boolean(c?.connected_account_id || c?.meta_campaign_id);
}

/**
 * Send SMS belongs to an SMS campaign of our own, and only while SMS can be sent at all (the
 * platform has no SMS gateway yet). A boost on Meta, Google or TikTok never shows it.
 */
export function canSendSMS(c: Pick<Campaign, "channel" | "connected_account_id" | "meta_campaign_id" | "platform"> | undefined, smsAvailable: boolean): boolean {
  return smsAvailable && c?.channel === "sms" && !runsOnAdPlatform(c);
}

export interface CampaignInput {
  name: string;
  campaign_type?: string;
  platform?: string;
  channel?: string;
  budget_daily?: number;
  budget_total?: number;
  currency?: string;
  funnel_id?: string;
  start_date?: string;
  end_date?: string;
}

/** GET /campaigns adds lead_counts (campaign id to attributed leads) to the page envelope. */
export type CampaignList = Paginated<Campaign> & { lead_counts?: Record<string, number> };

export interface CampaignMetrics {
  campaign_id: string;
  days: number;
  series: Array<{ date: string; impressions: number; clicks: number; leads: number; spend: number; ctr: number; cpl: number; currency: string }>;
  totals: { impressions: number; clicks: number; leads: number; spend: number; avg_ctr: number; avg_cpl: number; data_points: number };
}

export type SendSMSPayload = { segment_id: string; message: string };
/** The send becomes a broadcast in notifications-api that waits for approval in Broadcasts. */
export type SendSMSResult = { campaign_id: string; broadcast_id: string; status: string };

export const campaignsApi = {
  /** MarketFlow's own campaign records; q matches the name. */
  list: (params: { status?: string; platform?: string; campaign_type?: string; q?: string }, page: number, limit = LIST_PAGE_SIZE) =>
    apiClient.get<CampaignList>("/api/v1/campaigns", { params: { ...cleanFilters(params), page, limit } }).then((r) => r.data),
  get: (id: string) => apiClient.get<Campaign>(`/api/v1/campaigns/${id}`).then((r) => r.data),
  create: (data: CampaignInput) => apiClient.post<Campaign>("/api/v1/campaigns", data).then((r) => r.data),
  update: (id: string, data: Partial<CampaignInput>) => apiClient.put<Campaign>(`/api/v1/campaigns/${id}`, data).then((r) => r.data),
  /** Marks the campaign completed (the API keeps it for reporting). */
  remove: (id: string) => apiClient.delete(`/api/v1/campaigns/${id}`).then(() => undefined),
  /** Admins only: MarketFlow's campaign record for good (its leads stay, unlinked). */
  removePermanently: (id: string) => apiClient.delete(`/api/v1/campaigns/${id}/permanent`).then(() => undefined),
  pause: (id: string) => apiClient.post<Campaign>(`/api/v1/campaigns/${id}/pause`).then((r) => r.data),
  resume: (id: string) => apiClient.post<Campaign>(`/api/v1/campaigns/${id}/resume`).then((r) => r.data),
  metrics: (id: string, days = 30) =>
    apiClient.get<CampaignMetrics>(`/api/v1/analytics/campaigns/${id}`, { params: { days } }).then((r) => r.data),
  /**
   * Send a campaign SMS to a segment through notifications-api's broadcast engine (consent,
   * opt-outs, paced sends). The route carries the tenant UUID in the path
   * (POST /api/v1/{tenantID}/campaigns/{campaignID}/send-sms); without it the call was a 404.
   */
  sendSMS: (tenantId: string, campaignId: string, payload: SendSMSPayload) =>
    apiClient.post<SendSMSResult>(`/api/v1/${tenantId}/campaigns/${campaignId}/send-sms`, payload).then((r) => r.data),
};

/** Kept for existing imports; the one formatter is in @/lib/money (shared-ui-lib's). */
export { formatMoney } from "@/lib/money";
