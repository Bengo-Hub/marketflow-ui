import { apiClient } from "./client";

/**
 * A running campaign's budget, total limit and end date (marketflow-api adcampaigns budget.go,
 * plan section O). Lowering applies at once with Undo; anything that can raise spend waits for an
 * approving user (here or by WhatsApp) and never goes over the Run ads cap. Where the platform has
 * no total limit, MarketFlow holds it and pauses the campaign when the spend reaches it.
 */
export interface CampaignBudget {
  platform: string;
  currency: string;
  active: boolean;
  /** Where the platform keeps the budget: campaign, ad_set or ad_group. */
  level: string;
  /** daily, total (a lifetime budget the platform holds) or none. */
  mode: "daily" | "total" | "none" | string;
  daily?: number;
  total?: number;
  platform_cap?: number;
  min_platform_cap?: number;
  /** The total spend limit in force (absent for none) and who holds it. */
  cap?: number;
  cap_by?: "platform" | "marketflow" | string;
  spent: number;
  spend_known: boolean;
  start_date?: string;
  end_date?: string;
  end_by?: "platform" | "marketflow" | string;
  platform_end?: string;
  cap_reached_at?: string;
  can: { daily: boolean; cap: boolean; end: boolean; remove_cap: boolean };
  guided?: boolean;
  steps?: string[];
  manage_url?: string;
  notes: string[];
  min_daily?: number;
  /** A new budget or limit must be above spent x spend_floor. */
  spend_floor: number;
  /** The first day an end date may be (the budget time zone). */
  today: string;
  time_zone: string;
}

export interface BudgetChange {
  daily?: number;
  /** 0 removes the limit. */
  cap?: number;
  /** "" removes the end date. */
  end_date?: string;
}

/** One budget change (an optimiser record; Approve, Dismiss and Undo go through its routes). */
export interface BudgetRecord {
  id: string;
  at: string;
  kind: "budget" | "budget_reached" | string;
  title: string;
  points?: string[];
  status: "pending" | "applying" | "applied" | "undone" | "dismissed" | "failed" | string;
  error?: string;
  can_undo: boolean;
  by?: string;
}

export interface BudgetView {
  budget: CampaignBudget;
  changes: BudgetRecord[];
  run_ads_cap?: number;
}

export interface BudgetChangeResult {
  budget: CampaignBudget;
  applied?: BudgetRecord;
  pending?: BudgetRecord;
}

const path = (platform: string, account: string, external: string) =>
  `/api/v1/ads/campaigns/${platform}/${account}/${encodeURIComponent(external)}/budget`;

export const campaignBudgetApi = {
  get: (platform: string, account: string, external: string) => apiClient.get<BudgetView>(path(platform, account, external)).then((r) => r.data),
  change: (platform: string, account: string, external: string, change: BudgetChange & { campaign_name?: string }) =>
    apiClient.post<BudgetChangeResult>(path(platform, account, external), change).then((r) => r.data),
  act: (id: string, action: "approve" | "dismiss" | "undo") =>
    apiClient.post<BudgetRecord>(`/api/v1/ads-setup/optimise/${id}/${action}`).then((r) => r.data),
};

/** The form's values as typed: empty text keeps a value, a cleared limit or end removes it. */
export interface BudgetForm {
  daily: string;
  cap: string;
  end: string;
}

export function formOf(b: CampaignBudget): BudgetForm {
  return { daily: b.daily ? String(b.daily) : "", cap: b.cap ? String(b.cap) : "", end: b.end_date ?? "" };
}

/** Only what the owner changed, in the API's shape. */
export function changeOf(b: CampaignBudget, f: BudgetForm): BudgetChange {
  const out: BudgetChange = {};
  const near = (a: number, x: number) => Math.abs(a - x) < 0.005;
  const daily = Number(f.daily);
  if (b.can.daily && f.daily.trim() !== "" && Number.isFinite(daily) && !near(daily, b.daily ?? 0)) out.daily = daily;
  if (b.can.cap) {
    const cap = f.cap.trim() === "" ? 0 : Number(f.cap);
    if (Number.isFinite(cap) && !near(cap, b.cap ?? 0)) out.cap = cap;
  }
  if (b.can.end && f.end !== (b.end_date ?? "")) out.end_date = f.end;
  return out;
}

/** Whether the change can raise spend, so it waits for approval (the API decides the same way). */
export function raisesSpend(b: CampaignBudget, c: BudgetChange): boolean {
  if (c.daily !== undefined && c.daily > (b.daily ?? 0)) return true;
  if (c.cap !== undefined && (c.cap === 0 ? (b.cap ?? 0) > 0 : (b.cap ?? 0) > 0 && c.cap > (b.cap ?? 0))) return true;
  if (c.end_date !== undefined && (c.end_date === "" ? !!b.end_date : !!b.end_date && c.end_date > b.end_date)) return true;
  return false;
}

/** The smallest limit the platform takes now (above spend x spend_floor). */
export function minCap(b: CampaignBudget): number {
  return Math.floor(b.spent * (b.spend_floor || 1) * 100) / 100;
}

/** Share of the limit spent, 0 to 100 (0 without a limit). */
export function spentShare(b: CampaignBudget): number {
  if (!b.cap || b.cap <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((b.spent / b.cap) * 100)));
}

/** Problems details from a refused change (code invalid_budget, over_run_ads_cap, guided). */
export function budgetProblems(e: unknown): string[] {
  const d = (e as { response?: { data?: { details?: { problems?: unknown } } } })?.response?.data?.details?.problems;
  return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : [];
}
