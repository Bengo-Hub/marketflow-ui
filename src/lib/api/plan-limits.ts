/**
 * Plan limits and locked features (MarketFlow plan M2/M3): what a higher plan adds, the
 * refusals the API sends when a plan stops an action, and usage against a limit.
 */

/** A feature the current plan leaves out, and the plan that adds it. */
export interface LockedFeature {
  feature: string;
  plan: string;
  label: string;
}

/** "Plan Growth adds: Up to 15 videos per asset group". */
export const lockedLine = (l: LockedFeature) => `Plan ${l.plan} adds: ${l.label}`;

/** The locked entry for one feature, if the plan leaves it out. */
export const lockedFor = (locked: LockedFeature[] | undefined, feature: string) => locked?.find((l) => l.feature === feature);

/** Where the owner upgrades, inside the organisation (the same page the usage card links to). */
export const upgradeHref = (orgSlug: string) => `/${orgSlug}/settings/billing`;

/**
 * A refusal from a plan: 409 limit_reached (a storage or count limit) or 402 plan_required
 * (a feature a higher plan adds). The body is {error: <code>, message, details}.
 */
export interface PlanRefusal {
  code: "limit_reached" | "plan_required";
  message: string;
  /** What a higher plan keeps, for example "MarketFlow Lite keeps 150 files". */
  hint?: string;
  /** The plan that adds the feature (plan_required). */
  plan?: string;
  feature?: string;
}

export function planRefusal(e: unknown): PlanRefusal | null {
  const res = (e as { response?: { status?: number; data?: { error?: unknown; code?: unknown; message?: unknown; details?: Record<string, unknown> } } })?.response;
  const d = res?.data;
  if (!d) return null;
  const code = d.error === "limit_reached" || d.code === "limit_reached" ? "limit_reached" : d.error === "plan_required" || d.code === "plan_required" ? "plan_required" : null;
  if (!code) return null;
  const details = d.details ?? {};
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  return {
    code,
    message: str(d.message) ?? (code === "limit_reached" ? "Your plan's limit is reached." : "Your plan does not include this."),
    hint: str(details.plan_hint),
    plan: str(details.plan),
    feature: str(details.feature),
  };
}

/** The message and the hint in one line, for a toast. */
export const refusalLine = (r: PlanRefusal) => (r.hint ? `${sentence(r.message)} ${sentence(r.hint)}` : r.message);

/** Ends a line with a full stop unless it already ends a sentence. */
export const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** What Check now shows when the plan leaves it out. */
export const checkNowRefusal = (r: PlanRefusal) => (r.plan ? `Check now comes with the ${r.plan} plan` : r.message);

/** One usage figure; limit -1 means no limit. */
export interface Usage {
  used: number;
  limit: number;
}

export const unlimited = (u: Usage) => u.limit < 0;

/** "12 of 50", or "No limit (12 used)". */
export function usageText(u: Usage, unit = ""): string {
  const used = `${u.used.toLocaleString()}${unit}`;
  if (unlimited(u)) return `No limit (${used} used)`;
  return `${used} of ${u.limit.toLocaleString()}${unit}`;
}

/** Percent of the limit used, 0 to 100 (0 when there is no limit). */
export function usagePercent(u: Usage): number {
  if (unlimited(u) || u.limit === 0) return u.limit === 0 && u.used > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, Math.round((u.used / u.limit) * 100)));
}

/** True when a figure is at 80 percent of its limit or more. */
export const nearLimit = (u: Usage) => !unlimited(u) && usagePercent(u) >= 80;
