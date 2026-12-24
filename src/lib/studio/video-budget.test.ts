import { describe, expect, it } from "vitest";
import { budgetChoice, storedBudget } from "./video-budget";

describe("video budget", () => {
  it("offers the raise with its extra credits when the quote sends one", () => {
    expect(budgetChoice({ credits_needed: 40, raise_budget_usd: 4.5, full_quality_credits: 65 }, 0)).toEqual({
      kind: "raise",
      budgetUSD: 4.5,
      credits: 65,
      extra: 25,
    });
  });

  it("shows a raise already in force so it can go back to the standard limit", () => {
    expect(budgetChoice({ credits_needed: 65 }, 4.5)).toEqual({ kind: "raised", budgetUSD: 4.5 });
  });

  it("offers nothing when the plan kept full quality", () => {
    expect(budgetChoice({ credits_needed: 40 }, 0)).toBeNull();
    expect(budgetChoice({ credits_needed: 40, raise_budget_usd: 4.5 }, 0)).toBeNull();
  });

  it("reads only a real positive budget from the version", () => {
    expect(storedBudget({ budget_usd: 4.5 })).toBe(4.5);
    expect(storedBudget({ budget_usd: "4.5" })).toBe(0);
    expect(storedBudget({ budget_usd: 0 })).toBe(0);
    expect(storedBudget(undefined)).toBe(0);
  });
});
