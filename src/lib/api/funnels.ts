import { apiClient } from "./client";
import { LIST_PAGE_SIZE, cleanFilters, type Paginated } from "./types";

/** Server-side funnel list filters (q matches the name or link). */
export interface FunnelFilters {
  q?: string;
  status?: string;
  funnel_type?: string;
}

export const FUNNEL_TYPES = ["product_inquiry", "recruitment", "c9_challenge", "generic"] as const;
export const FUNNEL_STATUSES = ["draft", "published", "archived"] as const;
export const BLOCK_TYPES = ["form", "content", "whatsapp", "google_calendar", "product", "recruit"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export interface FunnelField {
  key: string;
  label: string;
  type?: "text" | "email" | "tel" | "number" | "date" | "textarea";
  required?: boolean;
  placeholder?: string;
}

/** One block of the public page (rendered by /f/{slug}). */
export interface FunnelStep {
  id?: string;
  block_type: BlockType;
  title?: string;
  description?: string;
  cta_text?: string;
  cta_url?: string;
  fields?: FunnelField[];
  product_code?: string;
  product_name?: string;
  product_image?: string;
  product_price?: string;
  product_cc?: string;
  whatsapp_message?: string;
}

/** Page copy and theme live in metadata (marketflow-api funnels.Meta* keys). */
export interface FunnelMeta {
  headline?: string;
  subheadline?: string;
  description?: string;
  brand_color?: string;
  hero_image_url?: string;
  /** A/B test (Sprint 7 #53, marketflow-api funnels.ABTest). */
  ab_test?: FunnelABTest | null;
  [k: string]: unknown;
}

export interface FunnelABTest {
  enabled: boolean;
  /** Percent of visitors who see version B (10-90). */
  split: number;
  b: { headline?: string; subheadline?: string; hero_image_url?: string };
}

export interface ABResult {
  views: number;
  leads: number;
  conversion_rate: number;
}

export interface Funnel {
  id: string;
  name: string;
  slug: string;
  funnel_type: string;
  status: string;
  steps?: FunnelStep[] | null;
  landing_page_html?: string | null;
  total_views?: number;
  total_submissions?: number;
  conversion_rate?: number;
  metadata?: FunnelMeta | null;
  published_at?: string | null;
  created_at: string;
}

export interface FunnelInput {
  name: string;
  slug: string;
  funnel_type?: string;
  steps?: FunnelStep[];
  landing_page_html?: string;
  metadata?: FunnelMeta;
}

export interface FunnelAnalytics {
  funnel_id: string;
  slug: string;
  total_steps: number;
  steps: Array<{ step_index: number; views: number; dropoff?: number; dropoff_rate?: number }>;
  lead_submissions: number;
  ab_test?: { enabled: boolean; a: ABResult; b: ABResult };
}

export const funnelsApi = {
  list: (filters: FunnelFilters, page: number, limit = LIST_PAGE_SIZE) =>
    apiClient.get<Paginated<Funnel>>("/api/v1/funnels", { params: { ...cleanFilters(filters), page, limit } }).then((r) => r.data),
  create: (data: FunnelInput) => apiClient.post<Funnel>("/api/v1/funnels", data).then((r) => r.data),
  update: (id: string, data: Partial<FunnelInput> & { status?: string }) => apiClient.put<Funnel>(`/api/v1/funnels/${id}`, data).then((r) => r.data),
  publish: (id: string) => apiClient.post<Funnel>(`/api/v1/funnels/${id}/publish`).then((r) => r.data),
  /** Archives the funnel (the API keeps the row). */
  archive: (id: string) => apiClient.delete(`/api/v1/funnels/${id}`).then(() => undefined),
  /** Deletes an archived funnel for good (admins). Its leads stay, keeping the funnel's name. */
  purge: (id: string) => apiClient.delete(`/api/v1/funnels/${id}/permanent`).then(() => undefined),
  analytics: (id: string) => apiClient.get<FunnelAnalytics>(`/api/v1/funnels/${id}/analytics`).then((r) => r.data),
};

/** "Bridal Package 2026" -> "bridal-package-2026" */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
