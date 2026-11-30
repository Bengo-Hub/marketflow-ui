import { describe, expect, it } from "vitest";
import { checkNowRefusal, lockedFor, lockedLine, nearLimit, planRefusal, refusalLine, upgradeHref, usagePercent, usageText } from "./plan-limits";

const apiError = (status: number, data: unknown) => ({ response: { status, data } });

describe("planRefusal", () => {
  it("reads a storage limit with its plan hint", () => {
    const r = planRefusal(
      apiError(409, {
        error: "limit_reached",
        message: "Your plan keeps 50 files.",
        details: { limit: "max_library_files", max: 50, used: 50, plan_hint: "MarketFlow Lite keeps 150 files" },
      }),
    );
    expect(r).toEqual({ code: "limit_reached", message: "Your plan keeps 50 files.", hint: "MarketFlow Lite keeps 150 files", plan: undefined, feature: undefined });
    expect(refusalLine(r!)).toBe("Your plan keeps 50 files. MarketFlow Lite keeps 150 files.");
  });

  it("reads Check now outside the plan", () => {
    const r = planRefusal(apiError(402, { error: "plan_required", message: "Upgrade", details: { feature: "ads_check_now", plan: "Pro" } }));
    expect(r?.code).toBe("plan_required");
    expect(checkNowRefusal(r!)).toBe("Check now comes with the Pro plan");
  });

  it("ignores any other error", () => {
    expect(planRefusal(apiError(409, { error: "brand_images_required" }))).toBeNull();
    expect(planRefusal(new Error("network"))).toBeNull();
  });

  it("falls back to a plain message when the server sends none", () => {
    expect(planRefusal(apiError(409, { error: "limit_reached" }))?.message).toBe("Your plan's limit is reached.");
  });
});

describe("usage", () => {
  it("formats used against the limit, and no limit for -1", () => {
    expect(usageText({ used: 12, limit: 50 })).toBe("12 of 50");
    expect(usageText({ used: 130, limit: 500 }, " MB")).toBe("130 MB of 500 MB");
    expect(usageText({ used: 3, limit: -1 })).toBe("No limit (3 used)");
  });

  it("works out the percent and the 80 percent warning", () => {
    expect(usagePercent({ used: 40, limit: 50 })).toBe(80);
    expect(nearLimit({ used: 40, limit: 50 })).toBe(true);
    expect(nearLimit({ used: 39, limit: 50 })).toBe(false);
    expect(usagePercent({ used: 70, limit: 50 })).toBe(100);
    expect(nearLimit({ used: 9999, limit: -1 })).toBe(false);
    expect(usagePercent({ used: 1, limit: 0 })).toBe(100);
  });
});

describe("locked features", () => {
  const locked = [{ feature: "ads_asset_uploads", plan: "Growth", label: "Up to 15 videos per asset group" }];
  it("writes the plan line and finds a feature", () => {
    expect(lockedLine(locked[0])).toBe("Plan Growth adds: Up to 15 videos per asset group");
    expect(lockedFor(locked, "ads_asset_uploads")?.plan).toBe("Growth");
    expect(lockedFor(locked, "other")).toBeUndefined();
    expect(lockedFor(undefined, "other")).toBeUndefined();
  });

  it("links to the plan page inside the organisation", () => {
    expect(upgradeHref("acme")).toBe("/acme/settings/billing");
  });
});
