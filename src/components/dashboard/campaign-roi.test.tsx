import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { averageNote, OutsideCampaigns, returnLabel } from "./campaign-roi";

afterEach(cleanup);

describe("campaign return labels", () => {
  it("signs the return and leaves it empty without spend", () => {
    expect(returnLabel(150.4)).toBe("+150%");
    expect(returnLabel(-20)).toBe("-20%");
    expect(returnLabel(undefined)).toBe("");
  });

  it("says where the average sale value came from", () => {
    expect(averageNote({ average_from: "none", average_sale_value: 0, currency: "KES" })).toContain("Only won deals count");
    expect(averageNote({ average_from: "won_deals", average_sale_value: 2500, currency: "KES" })).toContain("last 180 days");
    expect(averageNote({ average_from: "setting", average_sale_value: 2500, currency: "KES" })).toContain("your average sale value");
  });
});

describe("campaigns made outside MarketFlow", () => {
  it("shows their spend and results in their own currency, and no cost per result without one", () => {
    const base = { platform: "google", status: "active", currency: "USD", impressions: 900 };
    render(
      <OutsideCampaigns
        campaigns={[
          { ...base, external_campaign_id: "1", name: "Search ads", clicks: 40, results: 4, spend: 20, cost_per_result: 5 },
          { ...base, external_campaign_id: "2", name: "Display ads", clicks: 7, results: 0, spend: 3, cost_per_result: 0 },
        ]}
      />,
    );
    expect(screen.getByText("Made outside MarketFlow")).toBeTruthy();
    expect(screen.getAllByText("Search ads").length).toBeGreaterThan(0);
    const text = document.body.textContent ?? "";
    expect(text).toMatch(/USD|\$/);
    expect(text).not.toMatch(/(?<!\d)0\.00/);
  });
});
