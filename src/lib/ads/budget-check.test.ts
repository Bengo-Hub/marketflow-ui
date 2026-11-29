import { describe, expect, it } from "vitest";
import type { BudgetCheck, Optimisation } from "@/lib/api/ads";
import { EMPTY_FORM } from "./run-ads";
import { applyRecommendation, campaignBudgetInput, daysBetween, includeOptimisation, needsChange, recommendationText } from "./budget-check";

// The owner's example: Google at USD 5 a day for 7 days under a USD 10 cap.
const sevenDays: BudgetCheck = {
  currency: "USD",
  days: 7,
  total: 35,
  total_cap: 10,
  fits: false,
  cap_ok: false,
  daily_ok: true,
  platforms: [{ platform: "google", min_daily: 5, min_daily_usd: 5, daily: 5, daily_ok: true, recommended_daily: 5 }],
  min_cap: 35,
  recommended_cap: 35,
  max_days_at_cap: 2,
  problems: ["7 days at these daily budgets costs USD 35, over your cap of USD 10."],
  notes: [],
};

describe("budget check helpers", () => {
  it("recommends the cap the days need, or fewer days", () => {
    expect(needsChange(sevenDays)).toBe(true);
    const text = recommendationText(sevenDays) ?? "";
    expect(text).toContain("total cap of USD 35");
    expect(text).toContain("run for 2 days");
    expect(applyRecommendation(EMPTY_FORM, sevenDays).totalCap).toBe(35);
  });

  it("raises every platform under its minimum across the selection", () => {
    const b: BudgetCheck = {
      ...sevenDays,
      days: 3,
      total_cap: 0,
      platforms: [
        { platform: "meta", min_daily: 1, min_daily_usd: 1, daily: 2, daily_ok: true, recommended_daily: 2 },
        { platform: "tiktok", min_daily: 20, min_daily_usd: 20, daily: 10, daily_ok: false, recommended_daily: 20 },
      ],
      recommended_cap: 66,
    };
    expect(recommendationText(b)).toBe("Recommended: USD 20 a day on TikTok.");
    const f = applyRecommendation(EMPTY_FORM, b);
    expect(f.platforms.tiktok?.daily).toBe(20);
    expect(f.platforms.meta).toBeUndefined();
    expect(f.totalCap).toBeUndefined();
    expect(recommendationText({ ...b, fits: true })).toBeNull();
  });

  it("includes an optimisation by raising the daily budget and the cap it needs", () => {
    const o: Optimisation = { id: "meta_learning", platform: "meta", title: "", detail: "", status: "needs_budget", recommended_daily: 15, recommended_total: 105, included: false, cap_needed: 135 };
    const f = includeOptimisation({ ...EMPTY_FORM, totalCap: 100 }, o, "USD");
    expect(f.platforms.meta?.daily).toBe(15);
    expect(f.totalCap).toBe(135);
    expect(f.currency).toBe("USD");
  });

  it("builds a campaign's check like the API", () => {
    expect(daysBetween("2026-11-29", "2026-12-05")).toBe(7);
    expect(daysBetween("2026-12-05", "2026-11-29")).toBe(0);
    expect(campaignBudgetInput({ platform: "manual", budget_daily: 5, currency: "USD" })).toBeNull();
    expect(campaignBudgetInput({ platform: "google", budget_daily: 5, budget_total: 10, currency: "USD", start_date: "2026-11-29", end_date: "2026-12-05" })).toEqual({
      platforms: ["google"],
      days: 7,
      daily_budget: 5,
      total_cap: 10,
      currency: "USD",
    });
    expect(campaignBudgetInput({ platform: "tiktok", budget_total: 140, currency: "USD", start_date: "2026-11-29", end_date: "2026-12-05" })?.daily_budget).toBe(20);
    expect(campaignBudgetInput({ platform: "meta", budget_total: 140, currency: "USD" })).toBeNull();
  });
});
