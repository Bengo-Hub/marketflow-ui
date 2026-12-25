import type { Recap } from "@bengo-hub/shared-ui-lib/recap";
import { apiClient } from "./client";
import { API_URL } from "@/lib/urls";

/**
 * The customers' Year in Review (marketflow-api customerrecap): a customer's link opens their year
 * with a business, put together from the POS and online orders. Staff preview one contact's year
 * and send the links from a campaign.
 */

/** What a customer's link shows (customerrecap.Public). */
export interface CustomerRecapPage {
  business: { name: string; slug: string; logo_url?: string; primary_color?: string };
  first_name?: string;
  recap: Recap;
}

/** A public link read: the page, or why there is none. */
export type CustomerRecapRead =
  | { state: "ready"; page: CustomerRecapPage }
  | { state: "invalid" } // forged, expired or the person was erased
  | { state: "empty" } // nothing for the year
  | { state: "error" }; // a service could not answer; worth a retry

export async function readCustomerRecap(token: string): Promise<CustomerRecapRead> {
  try {
    const r = await fetch(`${API_URL}/api/v1/public/recap/${encodeURIComponent(token)}`, { cache: "no-store" });
    if (r.ok) return { state: "ready", page: (await r.json()) as CustomerRecapPage };
    if (r.status === 404) {
      // httpapi.ErrorResponse: { error, code }
      const body = (await r.json().catch(() => null)) as { code?: string } | null;
      return body?.code === "no_recap" ? { state: "empty" } : { state: "invalid" };
    }
    return { state: "error" };
  } catch {
    return { state: "error" };
  }
}

/** One contact's year as their link shows it (customerrecap.Preview); recap null when there is none. */
export interface CustomerRecapPreview {
  year: number;
  recap: Recap | null;
  url?: string;
}

/** What the send dialog may offer now (campaigns.RecapOptions). */
export interface RecapSendOptions {
  year?: number;
  open: boolean;
  channels: string[];
}

export interface SendRecapPayload {
  segment_id?: string;
  year?: number;
  channels?: ("sms" | "email" | "whatsapp")[];
  sms?: string;
  email_subject?: string;
  email_body?: string;
}

export interface SendRecapResult {
  campaign_id: string;
  broadcast_id: string;
  year: number;
  status: string;
}

/** The business's year across POS and online orders (customerrecap.BusinessYear). */
export interface BusinessYear {
  year: number;
  recap: Recap | null;
}

/** GET /api/v1/analytics/year-in-review?year=: the owner's combined year (analytics permission). */
export const businessRecapApi = {
  get: (year?: number) =>
    apiClient.get<BusinessYear>("/api/v1/analytics/year-in-review", { params: year ? { year } : undefined }).then((r) => r.data),
};

/** Display names of the recap's sources, for the "Not included" note. */
export const RECAP_SOURCE_NAMES = { pos: "In store", ordering: "Online orders" } as const;

export const customerRecapApi = {
  preview: (contactId: string, year?: number) =>
    apiClient
      .get<CustomerRecapPreview>(`/api/v1/contacts/${contactId}/year-in-review`, { params: year ? { year } : undefined })
      .then((r) => r.data),
  /** GET /api/v1/campaigns/year-in-review: the season's year, whether sends are open, the channels. */
  options: () => apiClient.get<RecapSendOptions>("/api/v1/campaigns/year-in-review").then((r) => r.data),
  /** POST /api/v1/{tenantID}/campaigns/{campaignID}/send-recap; waits for approval in Notifications. */
  send: (tenantId: string, campaignId: string, payload: SendRecapPayload) =>
    apiClient.post<SendRecapResult>(`/api/v1/${tenantId}/campaigns/${campaignId}/send-recap`, payload).then((r) => r.data),
};

/** The default texts, the same as marketflow-api's (the year is written in, never {year}). */
export function defaultRecapTexts(year: number) {
  return {
    sms: `Hi {first_name}, your ${year} with {business_name} is ready. See it here: {link}`,
    emailSubject: `Your ${year} with {business_name}`,
    emailBody:
      `Hi {first_name},\n\nThank you for choosing us in ${year}. We put your year with us on one page: ` +
      `what you came back for, your busiest month and more.\n\nSee your year: {link}\n\nSee you in ${year + 1}.`,
  };
}
