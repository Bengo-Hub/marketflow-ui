import { apiClient } from "./client";
import type { Paginated } from "./types";

/** A deal (marketflow-api ent.Deal). */
export interface Deal {
  id: string;
  title: string;
  contact_id?: string | null;
  lead_id?: string | null;
  account_id?: string | null;
  pipeline_id: string;
  stage_id: string;
  value?: number | null;
  currency: string;
  probability?: number | null;
  expected_close_date?: string | null;
  status: "open" | "won" | "lost" | string;
  lost_reason?: string | null;
  won_at?: string | null;
  lost_at?: string | null;
  metadata?: DealMetadata | null;
  created_at: string;
  updated_at?: string;
}

/**
 * A deal's pricing lives in its metadata (marketflow-api deals/pricing.go). "linked": the value is
 * the sum of line items picked from what the business already prices; "custom": the amount is
 * typed for uncosted work. needs_quote is set by the API when there is no amount yet.
 */
export interface DealMetadata {
  line_items?: DealLineItem[];
  pricing?: DealPricingMode;
  needs_quote?: boolean;
  [key: string]: unknown;
}

export type DealPricingMode = "linked" | "custom";

/** One priced line of a deal: the catalogue price is kept, the unit price is what was agreed. */
export interface DealLineItem {
  source: string;
  source_id?: string;
  kind?: string;
  name: string;
  /** Package, plan tier or billing cycle. */
  tier?: string;
  quantity: number;
  /** In the deal's currency; null while it is not costed. */
  unit_price: number | null;
  catalog_price?: number | null;
  catalog_currency?: string;
  amount?: number;
  note?: string;
}

/** Something the business already prices that a deal line can link to. */
export interface PriceOption {
  source: string;
  source_id: string;
  kind: string;
  name: string;
  description?: string;
  tier?: string;
  group?: string;
  catalog_price: number | null;
  catalog_currency: string;
  /** catalog_price in the deal currency; null when there is no price or no rate. */
  unit_price: number | null;
  currency: string;
}

/** A stage's deals summed by the API in the tenant's currency. */
export interface StageTotal {
  stage_id: string;
  count: number;
  total: number;
  currency: string;
  needs_quote: number;
  unconverted?: number;
}

/** Pricing the deal form sends: the API settles the value and needs_quote from it. */
export interface DealPricingInput {
  line_items: DealLineItem[];
  pricing: DealPricingMode;
}

export interface DealInput {
  title: string;
  pipeline_id: string;
  stage_id: string;
  contact_id?: string;
  lead_id?: string;
  value?: number;
  currency: string;
  expected_close_date?: string;
  metadata?: DealPricingInput;
}

export interface DealUpdate {
  title?: string;
  value?: number;
  currency?: string;
  expected_close_date?: string;
  probability?: number;
  /** Merged into the deal's metadata by the API. */
  metadata?: Partial<DealPricingInput>;
}

export const dealsApi = {
  list: (params: Record<string, string | number>) => apiClient.get<Paginated<Deal>>("/api/v1/deals", { params }).then((r) => r.data),
  get: (id: string) => apiClient.get<Deal>(`/api/v1/deals/${id}`).then((r) => r.data),
  create: (data: DealInput) => apiClient.post<Deal>("/api/v1/deals", data).then((r) => r.data),
  update: (id: string, data: DealUpdate) => apiClient.put<Deal>(`/api/v1/deals/${id}`, data).then((r) => r.data),
  move: (id: string, stageId: string) => apiClient.post<Deal>(`/api/v1/deals/${id}/move`, { stage_id: stageId }).then((r) => r.data),
  markWon: (id: string) => apiClient.post<Deal>(`/api/v1/deals/${id}/won`).then((r) => r.data),
  /** The API field is "reason"; the old client sent "lost_reason", which the API rejected. */
  markLost: (id: string, reason?: string) => apiClient.post<Deal>(`/api/v1/deals/${id}/lost`, { reason }).then((r) => r.data),
  priceOptions: (q: string, currency: string, signal?: AbortSignal) =>
    apiClient.get<{ data: PriceOption[]; currency: string }>("/api/v1/deals/price-options", { params: { q, currency }, signal }).then((r) => r.data.data ?? []),
  totals: (pipelineId: string) =>
    apiClient.get<{ data: StageTotal[]; currency: string }>("/api/v1/deals/totals", { params: { pipeline_id: pipelineId } }).then((r) => r.data),
};
