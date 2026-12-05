import { describe, expect, it } from "vitest";
import { creditsLabel, creditsRingState, includedLine } from "./credits-ring";
import type { CreditSnapshot, UsageMetric } from "@/lib/api/billing";

const snap = (bundle: number, quota: number, extra: Partial<CreditSnapshot> = {}): CreditSnapshot => ({
  service: "ai_credits",
  label: "AI credits",
  exempt: false,
  covered: true,
  bundle_balance: bundle,
  quota_balance: quota,
  unlimited: false,
  overage_pending_kes: 0,
  overage_cap_kes: 0,
  unit_price_kes: 10,
  bundles: [],
  ...extra,
});
const included = (used: number, limit: number): UsageMetric => ({
  name: "AI credits included in your plan", key: "ai_credits_monthly", used, limit, unit: "credits", resetDate: "",
});

describe("AI credits state", () => {
  it("reads hadia the way platform billing does: 51 left, 139 used this month, about 27% left", () => {
    const s = creditsRingState(snap(51, 0, { used_this_period: 139, added_this_period: 170 }), included(20, 20));
    expect(s).toMatchObject({ left: 51, usedThisMonth: 139, addedThisMonth: 170, level: "ok" });
    expect(s!.share).toBeCloseTo(51 / 190);
    expect(creditsLabel(s)).toBe("27% of AI credits left");
    // The plan's included credits are their own line, never mixed into the month's use.
    expect(includedLine(s)).toBe("Included in your plan: 20 of 20 used");
  });

  it("is full while nothing is used this month", () => {
    expect(creditsRingState(snap(150, 15), undefined)).toMatchObject({ left: 165, usedThisMonth: 0, share: 1, included: null });
  });

  it("turns low under a fifth and out at none", () => {
    expect(creditsRingState(snap(0, 10, { used_this_period: 90 }), undefined)?.level).toBe("low");
    const out = creditsRingState(snap(0, 0, { used_this_period: 20 }), undefined);
    expect(out?.level).toBe("out");
    expect(creditsLabel(out)).toBe("No AI credits left");
  });

  it("has no included line when the plan includes no credits", () => {
    expect(includedLine(creditsRingState(snap(5, 0), included(3, 0)))).toBeNull();
  });

  it("has no state for the platform tenant, exempt or unlimited", () => {
    expect(creditsRingState(snap(0, 0, { exempt: true }), undefined)).toBeNull();
    expect(creditsRingState(snap(0, 0, { unlimited: true }), undefined)).toBeNull();
    expect(creditsRingState(undefined, undefined)).toBeNull();
  });
});
