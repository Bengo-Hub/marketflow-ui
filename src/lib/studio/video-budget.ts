import type { VideoAdQuote } from "@/lib/api/video-ads";

/**
 * A video's own budget (owner, 2026-12-24): when its cost limit shows some scenes as pictures, the
 * business owner sees what keeping every scene costs and confirms it for this video only, up to the
 * platform's maximum. marketflow-ai works out the raise (raise_budget_usd) and its credits.
 */
export type BudgetChoice =
  | { kind: "raise"; budgetUSD: number; credits: number; extra: number }
  | { kind: "raised"; budgetUSD: number };

/** What the quote offers: a raise, the raise already in force, or nothing. */
export function budgetChoice(quote: Pick<VideoAdQuote, "raise_budget_usd" | "full_quality_credits" | "credits_needed">, budgetUSD: number): BudgetChoice | null {
  const raise = quote.raise_budget_usd ?? 0;
  if (raise > 0 && (quote.full_quality_credits ?? 0) > 0) {
    const credits = quote.full_quality_credits as number;
    return { kind: "raise", budgetUSD: raise, credits, extra: Math.max(0, credits - quote.credits_needed) };
  }
  if (budgetUSD > 0) return { kind: "raised", budgetUSD };
  return null;
}

/** The budget stored on the version (metadata.budget_usd), 0 when none is set. */
export function storedBudget(metadata: Record<string, unknown> | undefined): number {
  const v = metadata?.budget_usd;
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}
