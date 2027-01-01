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

/** The lead page's item in the list; "Make and link a lead page" stands on it while it is not done. */
export const LEAD_PAGE_ITEM = "campaign.lead_page";

/** What "Make and link a lead page" did: the page, how many asset groups open it, Google's refusals. */
export interface LeadPageResult {
  page: string;
  linked: number;
  refused: string[] | null;
  /** Google takes longer than the page can wait: the work goes on by itself and page is empty. */
  working?: boolean;
}

export const campaignSetupApi = {
  /** Makes the campaign's lead page when it has none and sends its ads there. */
  linkLeadPage: (accountId: string, campaignId: string) =>
    apiClient.post<LeadPageResult>(`/api/v1/ads-setup/${encodeURIComponent(accountId)}/campaigns/${encodeURIComponent(campaignId)}/lead-page`).then((r) => r.data),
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
