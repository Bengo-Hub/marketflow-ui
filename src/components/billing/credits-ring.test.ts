import { describe, expect, it } from "vitest";
import { creditsLabel, creditsRingState } from "./credits-ring";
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
const used = (n: number): UsageMetric => ({ name: "AI credits", key: "ai_credits_monthly", used: n, limit: 0, unit: "credits", resetDate: "" });

describe("credits ring", () => {
  it("shows the share left of the period's credits", () => {
    const s = creditsRingState(snap(150, 15), used(5));
    expect(s).toMatchObject({ left: 165, used: 5, total: 170, level: "ok" });
    expect(creditsLabel(s)).toBe("97% of AI credits left");
  });

  it("turns low under a fifth and out at none", () => {
    expect(creditsRingState(snap(0, 10), used(90))?.level).toBe("low");
    const out = creditsRingState(snap(0, 0), used(20));
    expect(out?.level).toBe("out");
    expect(creditsLabel(out)).toBe("No AI credits left");
  });

  it("has no ring for the platform tenant, exempt or unlimited", () => {
    expect(creditsRingState(snap(0, 0, { exempt: true }), undefined)).toBeNull();
    expect(creditsRingState(snap(0, 0, { unlimited: true }), undefined)).toBeNull();
    expect(creditsRingState(undefined, undefined)).toBeNull();
  });
});
