/**
 * The shared ad budget check in the UI (owner, 2026-11-29): an ad runs for any number of days but
 * never over its total cap, and every selected platform gets at least its lowest daily budget.
 * marketflow-api (POST /ads/budget-check, adbudget) does the check; these helpers turn its answer
 * into the owner's choices and words. The action button stays off until the answer fits.
 */
import { formatBudget } from "@/lib/money";
import type { BudgetCheck, BudgetCheckInput, Optimisation } from "@/lib/api/ads";
import type { RunAdsForm } from "@/lib/ads/run-ads";

export const AD_PLATFORMS = ["meta", "google", "tiktok"] as const;

const NAME: Record<string, string> = { meta: "Meta", google: "Google Ads", tiktok: "TikTok" };

/** True when the check needs to change something before the ads can run. */
export function needsChange(b: BudgetCheck | undefined | null): boolean {
  return !!b && !b.fits;
}

/** "USD 20 a day on TikTok and USD 5 a day on Google Ads, with a total cap of USD 175". */
export function recommendationText(b: BudgetCheck): string | null {
  if (b.fits) return null;
  const raised = b.platforms.filter((p) => p.recommended_daily > p.daily);
  const parts = raised.map((p) => `${formatBudget(p.recommended_daily, b.currency)} a day on ${NAME[p.platform] ?? p.platform}`);
  const capLow = b.total_cap > 0 && b.recommended_cap > b.total_cap;
  if (!parts.length && !capLow) return null;
  let text = parts.length ? `Recommended: ${parts.join(" and ")}` : "Recommended:";
  if (capLow) text += `${parts.length ? ", with" : ""} a total cap of ${formatBudget(b.recommended_cap, b.currency)}`;
  if (capLow && b.max_days_at_cap && b.max_days_at_cap >= 1 && b.max_days_at_cap < b.days) {
    text += `, or run for ${b.max_days_at_cap} ${b.max_days_at_cap === 1 ? "day" : "days"} within your cap`;
  }
  return `${text}.`;
}

/**
 * The Run ads form with the check's recommendation applied: each platform raised to its
 * recommended daily budget, and the cap raised to the recommended cap when it is too low.
 */
export function applyRecommendation(form: RunAdsForm, b: BudgetCheck): RunAdsForm {
  const platforms = { ...form.platforms };
  for (const p of b.platforms) {
    if (p.recommended_daily > p.daily) platforms[p.platform] = { ...platforms[p.platform], daily: Math.ceil(p.recommended_daily), tier: undefined };
  }
  const out: RunAdsForm = { ...form, currency: b.currency, platforms };
  if (b.total_cap > 0 && b.recommended_cap > b.total_cap) out.totalCap = Math.ceil(b.recommended_cap);
  return out;
}

/** What including a needs_budget optimisation changes: the platform's daily budget and, when the cap would not hold it, the cap. */
export function includeOptimisation(form: RunAdsForm, o: Optimisation, currency: string): RunAdsForm {
  if (!o.recommended_daily) return form;
  const out: RunAdsForm = {
    ...form,
    currency,
    platforms: { ...form.platforms, [o.platform]: { ...form.platforms[o.platform], daily: o.recommended_daily, tier: undefined } },
  };
  if (o.cap_needed && o.cap_needed > 0) out.totalCap = o.cap_needed;
  return out;
}

/** Days from one "YYYY-MM-DD" date to another, both included; 0 when either is missing or the end is first. */
export function daysBetween(start?: string, end?: string): number {
  if (!start || !end) return 0;
  const s = Date.parse(`${start.slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${end.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.round((e - s) / 86_400_000) + 1;
}

/**
 * The check's input for a campaign record, null when nothing is to check (not a paid platform or
 * no budget). Mirrors marketflow-api campaigns.budgetInput: with dates the days and total are
 * checked, without dates only the daily minimum.
 */
export function campaignBudgetInput(f: {
  platform?: string;
  budget_daily?: number;
  budget_total?: number;
  currency: string;
  start_date?: string;
  end_date?: string;
}): BudgetCheckInput | null {
  const platform = (f.platform ?? "").toLowerCase();
  if (!(AD_PLATFORMS as readonly string[]).includes(platform)) return null;
  const daily = f.budget_daily ?? 0;
  const total = f.budget_total ?? 0;
  if (daily <= 0 && total <= 0) return null;
  const days = daysBetween(f.start_date, f.end_date);
  if (daily > 0) return { platforms: [platform], days: Math.max(days, 1), daily_budget: daily, total_cap: days > 0 ? total : 0, currency: f.currency };
  if (days > 0) return { platforms: [platform], days, daily_budget: total / days, total_cap: 0, currency: f.currency };
  return null;
}
