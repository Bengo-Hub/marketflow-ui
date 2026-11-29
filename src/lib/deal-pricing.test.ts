import { describe, expect, it } from "vitest";
import { dealAmount, dealNeedsQuote, lineAmount, lineFromOption, linesTotal, manualLine, pricingNeedsQuote, pricingOf } from "./deal-pricing";
import type { DealLineItem } from "@/lib/api/deals";

const growth: DealLineItem = { source: "plan", source_id: "MF_GROWTH", name: "MarketFlow Growth", quantity: 3, unit_price: 4500.25, catalog_price: 5000 };
const software: DealLineItem = { source: "website", source_id: "software", name: "Web and mobile apps", quantity: 1, unit_price: null };

describe("deal pricing", () => {
  it("sums linked lines like the API", () => {
    expect(lineAmount(growth)).toBe(13500.75);
    expect(lineAmount(software)).toBeNull();
    expect(linesTotal([growth, software])).toBe(13500.75);
    expect(dealAmount("linked", [growth], 1)).toBe(13500.75);
  });

  it("uses the typed amount for a custom quote", () => {
    expect(dealAmount("custom", [software], 250000)).toBe(250000);
    expect(dealAmount("linked", [], 900)).toBe(900);
  });

  it("flags what still needs a quote", () => {
    expect(pricingNeedsQuote("linked", [software], null)).toBe(true);
    expect(pricingNeedsQuote("linked", [growth], null)).toBe(false);
    expect(pricingNeedsQuote("custom", [], 0)).toBe(true);
    expect(pricingNeedsQuote("custom", [], 10)).toBe(false);
    expect(dealNeedsQuote({ value: null, metadata: null })).toBe(true);
    expect(dealNeedsQuote({ value: 0, metadata: { needs_quote: false } })).toBe(false);
    expect(dealNeedsQuote({ value: 500, metadata: { needs_quote: true } })).toBe(true);
  });

  it("turns options and deals into form state", () => {
    const line = lineFromOption({ source: "plan", source_id: "P", kind: "PLAN", name: "Pro", tier: "monthly", catalog_price: 10, catalog_currency: "USD", unit_price: 1300, currency: "KES" });
    expect(line).toMatchObject({ quantity: 1, unit_price: 1300, catalog_price: 10, catalog_currency: "USD", tier: "monthly" });
    expect(manualLine("  API integration ")).toEqual({ source: "manual", name: "API integration", quantity: 1, unit_price: null });
    expect(pricingOf({ value: 8000, metadata: { pricing: "linked", line_items: [growth] } }).mode).toBe("linked");
    expect(pricingOf({ value: 8000, metadata: { pricing: "custom", line_items: [growth] } })).toMatchObject({ mode: "custom", custom: 8000 });
    expect(pricingOf(null)).toEqual({ mode: "custom", lines: [], custom: null });
  });
});
