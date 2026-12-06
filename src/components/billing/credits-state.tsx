"use client";

import { useCredits, useUsage } from "@/hooks/use-billing";
import type { CreditSnapshot, UsageMetric } from "@/lib/api/billing";
import { cn } from "@/lib/utils";

/**
 * The one reading of the business's AI credits (owner, 2026-12-05). The avatar ring, the account
 * menu card, the low credits notice and the billing page's AI credits card all take their numbers
 * from here, so they can never disagree again (the card said 20 used and 71 in all while platform
 * billing said 139 used this month).
 */

/** Below this share of the month's credits left, the ring and notice turn amber; at none, red. */
export const LOW_SHARE = 0.2;

/** The plan metric of the credits the plan includes each period. */
export const INCLUDED_METRIC = "ai_credits_monthly";

export type CreditsState = {
  /** Credits left to use now: bought plus the plan's included credits still unused. */
  left: number;
  /** Credits used since the month started, refunds taken off (subscriptions-api used_this_period). */
  usedThisMonth: number;
  /** Credits added since the month started: bundles, grants and adjustments. */
  addedThisMonth: number;
  /** left over left plus used this month; 1 while nothing is used yet. */
  share: number;
  level: "ok" | "low" | "out";
  /** The plan's included credits this period, or null when the plan includes none. */
  included: { used: number; limit: number } | null;
  /**
   * Credits owed (decision 267): finished work that cost more than was left took the balance to
   * 0 and the rest is owed. The next bundle or grant pays it first. 0 when nothing is owed.
   */
  owed: number;
};

/**
 * The AI credits state from the credits snapshot and the plan's included-credits metric. Exempt
 * and unlimited businesses (the platform tenant among them) have none (null).
 */
export function creditsRingState(snap: CreditSnapshot | undefined, metric: UsageMetric | undefined): CreditsState | null {
  if (!snap || snap.exempt || snap.unlimited) return null;
  const left = Math.max(0, snap.bundle_balance + snap.quota_balance);
  const usedThisMonth = Math.max(0, snap.used_this_period ?? 0);
  const addedThisMonth = Math.max(0, snap.added_this_period ?? 0);
  const whole = left + usedThisMonth;
  const share = whole > 0 ? left / whole : 0;
  const level: CreditsState["level"] = left <= 0 ? "out" : share < LOW_SHARE ? "low" : "ok";
  const included = metric && metric.limit > 0 ? { used: Math.max(0, metric.used), limit: metric.limit } : null;
  const owed = Math.max(0, snap.owed_units ?? 0);
  return { left, usedThisMonth, addedThisMonth, share, level, included, owed };
}

/** "12 credits owed. Your next bundle pays them first." or null when nothing is owed. */
export function owedLine(state: CreditsState | null): string | null {
  if (!state || state.owed <= 0) return null;
  const n = state.owed.toLocaleString();
  return `${n} ${state.owed === 1 ? "credit" : "credits"} owed for work already delivered. Your next bundle pays ${state.owed === 1 ? "it" : "them"} first.`;
}

/** The share left as a whole percent. */
export const sharePercent = (state: CreditsState) => Math.round(state.share * 100);

/** "Included in your plan: 20 of 20 used", the same words as the billing page. */
export function includedLine(state: CreditsState | null): string | null {
  if (!state?.included) return null;
  return `Included in your plan: ${state.included.used.toLocaleString()} of ${state.included.limit.toLocaleString()} used`;
}

/** The business's AI credits as the ring, card and notice show them. */
export function useCreditsState(): CreditsState | null {
  const credits = useCredits();
  const usage = useUsage();
  const snap = credits.data?.find((s) => s.service === "ai_credits");
  const metric = usage.data?.metrics.find((m) => m.key === INCLUDED_METRIC);
  return creditsRingState(snap, metric);
}

/** Left and used this month, with the plan's included credits under them. */
export function CreditsFigures({ state, className }: { state: CreditsState; className?: string }) {
  const included = includedLine(state);
  const owed = owedLine(state);
  return (
    <div className={className}>
      <dl className="grid grid-cols-2 gap-2 text-center">
        <div>
          <dt className="text-xs text-muted-foreground">Left</dt>
          <dd className={cn("font-semibold tabular-nums", state.level === "out" && "text-destructive")}>{state.left.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Used this month</dt>
          <dd className="font-semibold tabular-nums">{state.usedThisMonth.toLocaleString()}</dd>
        </div>
      </dl>
      {included && <p className="mt-2 text-xs text-muted-foreground">{included}</p>}
      {owed && (
        <p role="note" className="mt-2 text-xs font-medium text-warning">
          {owed}
        </p>
      )}
    </div>
  );
}
