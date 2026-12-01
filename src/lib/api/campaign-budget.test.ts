import { describe, expect, it } from "vitest";
import { budgetProblems, changeOf, formOf, minCap, raisesSpend, spentShare, type CampaignBudget } from "./campaign-budget";

const base: CampaignBudget = {
  platform: "google",
  currency: "USD",
  active: true,
  level: "campaign",
  mode: "daily",
  daily: 20,
  cap: 300,
  cap_by: "marketflow",
  spent: 50,
  spend_known: true,
  end_date: "2026-12-20",
  can: { daily: true, cap: true, end: true, remove_cap: true },
  notes: [],
  spend_floor: 1.1,
  today: "2026-12-01",
  time_zone: "Africa/Nairobi",
};

describe("campaign budget form", () => {
  it("sends only what changed", () => {
    const f = formOf(base);
    expect(changeOf(base, f)).toEqual({});
    expect(changeOf(base, { ...f, daily: "15" })).toEqual({ daily: 15 });
    expect(changeOf(base, { ...f, cap: "" })).toEqual({ cap: 0 });
    expect(changeOf(base, { ...f, end: "" })).toEqual({ end_date: "" });
    expect(changeOf({ ...base, can: { ...base.can, daily: false } }, { ...f, daily: "99" })).toEqual({});
  });

  it("knows what waits for approval", () => {
    expect(raisesSpend(base, { daily: 25 })).toBe(true);
    expect(raisesSpend(base, { daily: 15 })).toBe(false);
    expect(raisesSpend(base, { cap: 0 })).toBe(true);
    expect(raisesSpend(base, { cap: 250 })).toBe(false);
    expect(raisesSpend({ ...base, cap: undefined }, { cap: 500 })).toBe(false);
    expect(raisesSpend(base, { end_date: "2026-12-31" })).toBe(true);
    expect(raisesSpend(base, { end_date: "" })).toBe(true);
    expect(raisesSpend({ ...base, end_date: undefined }, { end_date: "2026-12-10" })).toBe(false);
  });

  it("reads the limits and refusals", () => {
    expect(minCap(base)).toBe(55);
    expect(spentShare(base)).toBe(17);
    expect(spentShare({ ...base, cap: undefined })).toBe(0);
    expect(budgetProblems({ response: { data: { details: { problems: ["Too low.", 3] } } } })).toEqual(["Too low."]);
    expect(budgetProblems(new Error("x"))).toEqual([]);
  });
});
