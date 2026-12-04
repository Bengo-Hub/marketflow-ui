import { apiClient } from "./client";
import { costReportQueryString, type CostReportQuery } from "@/lib/platform-costs";

/** One month's charges against media cost, for every tenant or one row of the table. */
export interface CostReportLine {
  versions: number;
  credits_charged: number;
  credits_kes: number;
  media_cost_usd: number;
  media_cost_kes: number;
  /** (credits_kes - media_cost_kes) / credits_kes; null when nothing was charged. */
  margin: number | null;
  below_floor: boolean;
}

export interface CostReportTenant extends CostReportLine {
  tenant_id: string;
  name: string;
  slug: string;
}

/** GET /api/v1/admin/platform/cost-report (platform owner only). */
export interface CostReport {
  month: string;
  fx_kes_per_usd: number;
  fx_source: "treasury" | "registry" | string;
  credit_value_kes: number;
  margin_floor: number;
  totals: CostReportLine;
  tenants: CostReportTenant[];
  pagination: { page: number; page_size: number; total: number };
  /** Costs the report does not count yet, in plain words. */
  gaps: string[];
  /** The month by feature and by provider route, its days, the six months up to it, and the platform owner's own spend (no credits). */
  by_feature?: CostReportGroup[];
  by_route?: CostReportGroup[];
  daily?: CostReportDay[];
  monthly?: CostReportDay[];
  platform_owner?: CostReportLine & { slug: string };
  /** Measured AI cost (chat, team, help, scripts, media), the fixed outputs' unit margins and each plan's worst case. */
  ai_use?: AIUseReport;
}

/** One kind of AI use over the month, all businesses. Free use and media have no fixed price, so no margin. */
export interface AIUseKind {
  kind: string;
  free: boolean;
  cost_usd: number;
  cost_kes: number;
  units: number;
  unit_cost_kes?: number;
  unit_credits?: number;
  unit_revenue_kes?: number;
  margin: number | null;
  below_floor: boolean;
}

/** A MarketFlow plan's price against the most its included credits and free use can cost a month. */
export interface AIUsePlan {
  code: string;
  price_kes: number;
  included_credits: number;
  free_turns_daily: number;
  credits_cost_kes: number;
  free_budget_kes: number;
  worst_case_cost_kes: number;
  margin: number | null;
  below_floor: boolean;
}

export interface AIUseReport {
  cost_usd: number;
  cost_kes: number;
  free_cost_kes: number;
  tenants: number;
  kinds: AIUseKind[];
  plans: AIUsePlan[];
  max_free_cost_kes_one_tenant: number;
  notes?: string[];
}

export interface CostReportGroup extends CostReportLine {
  key: string;
}

export interface CostReportDay extends CostReportLine {
  /** YYYY-MM-DD, or YYYY-MM in the monthly trend. */
  day: string;
}

export const platformCostsApi = {
  report: (q: CostReportQuery) =>
    apiClient.get<CostReport>(`/api/v1/admin/platform/cost-report?${costReportQueryString(q)}`).then((r) => ({
      ...r.data,
      tenants: r.data.tenants ?? [],
      gaps: r.data.gaps ?? [],
    })),
};
