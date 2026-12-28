import { describe, expect, it } from "vitest";
import { pageAdCampaigns, type AdCampaignRow } from "./ad-campaigns";

const row = (key: string, over: Partial<AdCampaignRow> = {}): AdCampaignRow => ({
  key,
  platform: "meta",
  made_in_marketflow: false,
  name: key,
  status: "active",
  impressions: 0,
  clicks: 0,
  conversions: 0,
  spend: 0,
  leads: 0,
  can_toggle: true,
  ...over,
});

const rows = [
  row("Aloe December", { spend: 50, account_name: "Shop Ads" }),
  row("Gel promo", { platform: "google", spend: 200, status: "paused" }),
  row("Recruit", { platform: "marketflow", made_in_marketflow: true, spend: 0 }),
  row("Aloe January", { platform: "tiktok", spend: 10, made_in_marketflow: true }),
];

describe("pageAdCampaigns", () => {
  it("pages the merged list and keeps the full total", () => {
    const p1 = pageAdCampaigns(rows, {}, null, 1, 3);
    expect(p1.total).toBe(4);
    expect(p1.data.map((r) => r.key)).toEqual(["Aloe December", "Gel promo", "Recruit"]);
    expect(pageAdCampaigns(rows, {}, null, 2, 3).data.map((r) => r.key)).toEqual(["Aloe January"]);
  });

  it("clamps a page past the end to the last page", () => {
    expect(pageAdCampaigns(rows, {}, null, 9, 3).page).toBe(2);
  });

  it("filters by platform, status, made in MarketFlow and every search word", () => {
    expect(pageAdCampaigns(rows, { platform: "google" }, null, 1, 20).total).toBe(1);
    expect(pageAdCampaigns(rows, { status: "paused" }, null, 1, 20).total).toBe(1);
    expect(pageAdCampaigns(rows, { made: "yes" }, null, 1, 20).total).toBe(2);
    expect(pageAdCampaigns(rows, { q: "aloe" }, null, 1, 20).total).toBe(2);
    expect(pageAdCampaigns(rows, { q: "aloe shop" }, null, 1, 20).data.map((r) => r.key)).toEqual(["Aloe December"]);
  });

  it("shows a campaign being deleted only under its own status", () => {
    const more = [...rows, row("Old post", { status: "deleting" })];
    expect(pageAdCampaigns(more, {}, null, 1, 20).total).toBe(4);
    expect(pageAdCampaigns(more, { status: "all", q: "old" }, null, 1, 20).total).toBe(0);
    expect(pageAdCampaigns(more, { status: "deleting" }, null, 1, 20).data.map((r) => r.key)).toEqual(["Old post"]);
  });

  it("sorts numbers and names over the whole list before paging", () => {
    expect(pageAdCampaigns(rows, {}, { key: "spend", dir: "desc" }, 1, 1).data[0].key).toBe("Gel promo");
    expect(pageAdCampaigns(rows, {}, { key: "name", dir: "asc" }, 1, 2).data.map((r) => r.key)).toEqual(["Aloe December", "Aloe January"]);
  });
});
