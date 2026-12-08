import { apiClient } from "./client";

/**
 * One Google campaign's setup list (growth plan Phase 1): lead page or funnel, booking link, lead
 * form, conversions, logo and privacy link. Each item is done, or says what is missing with a link
 * to the exact page. GET /api/v1/ads-setup/google/campaign-setup, read only.
 */
export interface CampaignSetupItem {
  key: string;
  title: string;
  status: "ok" | "action" | "warning" | "info" | "unknown";
  detail: string;
  link?: { label: string; url: string };
}

export interface CampaignSetup {
  campaign_id: string;
  items: CampaignSetupItem[];
}

export const campaignSetupApi = {
  /** Null when the API does not offer the list yet (404). */
  get: (accountId: string, campaignId: string) =>
    apiClient
      .get<CampaignSetup>("/api/v1/ads-setup/google/campaign-setup", { params: { account_id: accountId, campaign_id: campaignId } })
      .then((r) => ({ ...r.data, items: r.data?.items ?? [] }) as CampaignSetup)
      .catch((e: { response?: { status?: number } }) => {
        if (e?.response?.status === 404) return null;
        throw e;
      }),
};

/** An in-app link starts with "/"; a provider page opens in a new tab. */
export const isExternal = (url: string) => /^https?:\/\//.test(url);
