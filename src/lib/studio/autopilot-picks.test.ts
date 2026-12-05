import { describe, expect, it } from "vitest";
import type { Offering } from "@/lib/api/creative";
import type { TodayPrompt } from "@/lib/api/today-prompts";
import { defaultPicks, ideaOfferingName, offeringPickKey, pickList, recommendedOfferings } from "./autopilot-picks";

const pos: Offering = { source: "pos", source_id: "1", type: "SERVICE", name: "Duka POS", photo_urls: ["https://x/pos.jpg"] };
const erp: Offering = { source: "pos", source_id: "2", type: "SERVICE", name: "Bengo ERP", photo_urls: ["https://x/erp.jpg"] };
const web: Offering = { source: "pos", source_id: "3", type: "SERVICE", name: "Business website" };
const domain: Offering = { source: "pos", source_id: "4", type: "GOODS", name: "Domain renewal", photo_urls: ["https://x/d.jpg"] };

const idea = (offering: string, why: string): TodayPrompt => ({ title: offering, format: "video", offering, why_today: why, prompt: `An ad for ${offering}` });

describe("autopilot picks", () => {
  const catalogue = [domain, pos, erp, web];
  const rec = recommendedOfferings([idea("Duka POS", "Shops restock before Christmas"), idea("Business website", "New year, new site")], catalogue);

  it("recommends the catalogue items today's ideas name, with the reason", () => {
    expect([...rec.keys()].sort()).toEqual([offeringPickKey(pos), offeringPickKey(web)].sort());
    expect(rec.get(offeringPickKey(pos))?.why).toBe("Shops restock before Christmas");
  });

  it("lists recommended items first and adds search results without duplicates", () => {
    const extra: Offering = { source: "pos", source_id: "9", type: "SERVICE", name: "MarketFlow", photo_urls: ["https://x/mf.jpg"] };
    const list = pickList(catalogue, [erp, extra], rec);
    expect(list.slice(0, 2).map((o) => o.name).sort()).toEqual(["Business website", "Duka POS"]);
    expect(list.map((o) => o.name)).toContain("MarketFlow");
    expect(list.filter((o) => o.source_id === "2")).toHaveLength(1);
  });

  it("starts a new autopilot with recommended items that have a photo", () => {
    expect(defaultPicks(pickList(catalogue, [], rec), rec).map((o) => o.name)).toEqual(["Duka POS"]);
  });

  it("recommends nothing without ideas", () => {
    expect(recommendedOfferings(undefined, catalogue).size).toBe(0);
  });
});

describe("today's idea names", () => {
  it("drops the price the writer adds and matches the exact catalogue name", () => {
    const ai: Offering = { source: "pos", source_id: "a1", type: "SERVICE", name: "AI Fundamentals", photo_urls: ["https://x/a.jpg"] };
    const gen: Offering = { source: "pos", source_id: "a2", type: "SERVICE", name: "Generative AI & Large Language Models" };
    const biz: Offering = { source: "pos", source_id: "a3", type: "SERVICE", name: "AI for Business & Leaders" };
    expect(ideaOfferingName({ offering: "AI Fundamentals (KES 14,000)" })).toBe("AI Fundamentals");
    expect(ideaOfferingName({ offering: "Tech Explorers (Ages 6-10)" })).toBe("Tech Explorers (Ages 6-10)");
    expect(ideaOfferingName({ offering: "POS System" })).toBe("POS System");
    const rec = recommendedOfferings([idea("AI Fundamentals (KES 14,000)", "Kids are on break")], [gen, biz, ai]);
    expect([...rec.keys()]).toEqual([offeringPickKey(ai)]);
  });
});
