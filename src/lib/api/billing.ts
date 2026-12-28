import axios from "axios";
import { authorizationHeader, subscriptionsClient } from "./client";

/** GET /api/v1/subscription (subscriptions-api SubscriptionResult). */
export interface TenantSubscription {
  plan_code: string;
  plan_name: string;
  tier_order?: number;
  status: string;
  trial_ends_at?: string | null;
  current_period_start?: string;
  current_period_end?: string;
  cancelled_at?: string | null;
  features?: string[];
  limits?: Record<string, number>;
}

/** One metered figure for the current billing period; limit 0 or below means no cap. */
export interface UsageMetric {
  name: string;
  key: string;
  used: number;
  limit: number;
  unit: string;
  resetDate: string;
}

export interface UsageSummary {
  metrics: UsageMetric[];
  billingPeriod?: { start: string; end: string };
  plan?: string;
}

/** ai_credits, sms, or a WhatsApp category (whatsapp_marketing, whatsapp_utility, whatsapp_authentication, whatsapp_service). */
export type CreditService = "ai_credits" | "sms" | "whatsapp" | "whatsapp_marketing" | "whatsapp_utility" | "whatsapp_authentication" | "whatsapp_service";

export interface CreditBundle {
  code: string;
  units: number;
  price_kes: number;
}

/** GET /api/v1/credits: one prepaid service as subscriptions-api sees it for this tenant. */
export interface CreditSnapshot {
  service: CreditService | string;
  label: string;
  exempt: boolean;
  covered: boolean;
  /** False while the channel is switched off at platform level (SMS until its provider is set up): nothing can be bought or used. */
  available?: boolean;
  /** "whatsapp" for the WhatsApp categories; name is the category in plain words. */
  group?: string;
  name?: string;
  /** A WhatsApp category's explanation in plain words. */
  explainer?: string;
  reason?: string;
  bundle_balance: number;
  quota_balance: number;
  unlimited: boolean;
  tier_code?: string;
  overage_pending_kes: number;
  overage_cap_kes: number;
  unit_price_kes: number;
  bundles: CreditBundle[];
  /** What a purchase of another WhatsApp kind fills this kind up to; absent when credits do not move between kinds. */
  starting_units?: number;
  /**
   * The current UTC month from the same ledger sums as the platform billing "used this month"
   * column: used is spends less refunds, added is bundles bought, grants and positive
   * adjustments. Missing on an older server.
   */
  period_start?: string;
  used_this_period?: number;
  added_this_period?: number;
  /**
   * AI credits owed (decision 267): finished work cost more than was left, the balance went to 0
   * and the rest is owed until the next bundle or grant pays it. Missing on an older server.
   */
  owed_units?: number;
}

/** GET /api/v1/credits purchase_issues: a paid purchase whose credits are not in yet. */
export interface PurchaseIssue {
  intent_id: string;
  /** retrying: being added again automatically; failed: support adds it by hand. */
  status: "retrying" | "failed" | string;
  attempts: number;
  first_seen_at: string;
  /** True once the alert to the platform admins was recorded as sent. Missing on an older server. */
  support_alerted?: boolean;
}

export interface CreditLedgerEntry {
  id: string;
  action: "grant" | "topup" | "deduction" | "refund" | "adjustment" | "overage" | string;
  tokens: number;
  new_balance: number;
  description?: string;
  created_at: string;
  /** "plan" when the row moved the plan's included credits, "bundle" for bought ones. */
  wallet?: "plan" | "bundle";
}

export interface CreditHistoryPage {
  data: CreditLedgerEntry[];
  total: number;
  offset: number;
}

export interface PurchaseIntent {
  intent_id: string;
  status: string;
  amount: string;
  currency: string;
  initiate_url?: string;
  authorization_url?: string;
}

/** GET /admin/credits/tenants: one business's position in one credit service (platform owner only). */
export interface AdminCreditRow {
  tenant_id: string;
  slug: string;
  name: string;
  exempt: boolean;
  plan_name?: string;
  plan_status?: string;
  status: "active" | "capped" | "not_activated" | "exempt" | string;
  activated: boolean;
  bundle_balance: number;
  quota_balance: number;
  unlimited: boolean;
  units_used_month: number;
  last_activity_at?: string | null;
}

export interface AdminCreditPage {
  service: string;
  data: AdminCreditRow[];
  total: number;
  limit: number;
  offset: number;
}

export interface TreasuryWallet {
  id: string;
  balance: number | string;
  currency: string;
  is_active: boolean;
}

const TREASURY_API_URL = (process.env.NEXT_PUBLIC_TREASURY_API_URL || "https://booksapi.codevertexafrica.com").replace(/\/$/, "");

export const billingApi = {
  subscription: () => subscriptionsClient.get<TenantSubscription>("/api/v1/subscription").then((r) => r.data),
  usage: () =>
    subscriptionsClient.get<UsageSummary>("/api/v1/usage").then((r) => ({ ...r.data, metrics: r.data.metrics ?? [] })),
  credits: () =>
    subscriptionsClient.get<{ services: CreditSnapshot[] }>("/api/v1/credits").then((r) => r.data.services ?? []),
  /** The whole GET /api/v1/credits answer: the snapshots and any paid purchase not granted yet. */
  creditsWithIssues: () =>
    subscriptionsClient
      .get<{ services?: CreditSnapshot[]; purchase_issues?: PurchaseIssue[] }>("/api/v1/credits")
      .then((r) => ({ services: r.data.services ?? [], purchaseIssues: r.data.purchase_issues ?? [] })),
  /** One page of a service's credit history, newest first; total counts every row. */
  creditHistory: (service: CreditService, limit = 10, offset = 0) =>
    subscriptionsClient
      .get<{ data: CreditLedgerEntry[]; total?: number }>(`/api/v1/credits/${service}/transactions`, { params: { limit, offset } })
      .then((r): CreditHistoryPage => {
        const data = r.data.data ?? [];
        return { data, total: r.data.total ?? offset + data.length, offset };
      }),
  buyCredits: (service: CreditService, code: string, returnUrl: string) =>
    subscriptionsClient
      .post<PurchaseIntent>(`/api/v1/credits/${service}/purchase`, { kind: "bundle", code, return_url: returnUrl })
      .then((r) => r.data),
  /**
   * Grants a paid purchase now (subscriptions-api asks Treasury first): "granted", or "pending"
   * while the payment is still open. The payment event grants the same purchase once, whichever
   * comes first.
   */
  confirmCreditPurchase: (intentId: string) =>
    subscriptionsClient
      .post<{ status: "granted" | "pending" | string }>(`/api/v1/credits/purchases/${encodeURIComponent(intentId)}/confirm`, {}, {
        validateStatus: (s) => s === 200 || s === 202,
      })
      .then((r) => (r.status === 202 ? "pending" : "granted") as "granted" | "pending"),
  adminCredits: (params: { service: CreditService; q?: string; status?: string; limit: number; offset: number }) =>
    subscriptionsClient
      .get<AdminCreditPage>("/api/v1/admin/credits/tenants", {
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")),
      })
      .then((r) => ({ ...r.data, data: r.data.data ?? [] })),
  /** Adds units without a payment. The key makes a repeated click a no-op on the server. */
  grantCredits: (tenantId: string, service: CreditService, units: number, reason: string, key: string) =>
    subscriptionsClient
      .post(`/api/v1/admin/tenants/${tenantId}/credits/${service}/grant`, { units, reason, key })
      .then((r) => r.data),
  /**
   * The signed-in user's Treasury wallet. MarketFlow no longer takes ad money (ad budgets are
   * paid on the client's own ad account), so the page only shows money paid in under the old flow.
   */
  wallet: async (tenantSlug: string) =>
    axios
      .get<TreasuryWallet>(`${TREASURY_API_URL}/api/v1/${encodeURIComponent(tenantSlug)}/wallets/me`, {
        headers: { Authorization: (await authorizationHeader()) ?? "" },
        timeout: 15000,
      })
      .then((r) => r.data),
};

export function kes(n: number | string | undefined | null): string {
  const v = typeof n === "string" ? Number(n) : n ?? 0;
  return `KES ${(Number.isFinite(v) ? v : 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
}

/** A WhatsApp category (whatsapp_marketing, whatsapp_utility, ...); the categories share one card. */
export function isWhatsAppCredit(s: CreditSnapshot): boolean {
  return s.group === "whatsapp" || s.service.startsWith("whatsapp");
}

/**
 * The billing page's prepaid cards: AI credits, WhatsApp (every category together) and SMS, with
 * whether SMS can be bought. SMS is off at platform level until its provider is set up (owner,
 * 2026-12-04), and then it is shown greyed with nothing to buy; an older server without the
 * available flag keeps it buyable.
 */
export function creditCards(all: CreditSnapshot[]) {
  const sms = all.find((s) => s.service === "sms");
  return {
    ai: all.find((s) => s.service === "ai_credits"),
    whatsapp: all.filter(isWhatsAppCredit),
    sms,
    smsAvailable: !!sms && sms.available !== false,
  };
}
