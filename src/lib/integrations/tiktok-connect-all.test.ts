import { describe, expect, it } from "vitest";
import { joinNames, tiktokStepsLeft } from "./tiktok-connect-all";

const cards = [
  { id: "tiktok", name: "TikTok" },
  { id: "meta", name: "Meta" },
  { id: "tiktok_accounts", name: "TikTok comments" },
  { id: "tiktok_ads", name: "TikTok for Business" },
];

describe("tiktokStepsLeft", () => {
  it("lists what is left in the order the API chains it", () => {
    expect(tiktokStepsLeft(cards, () => false).map((s) => s.id)).toEqual(["tiktok_ads", "tiktok", "tiktok_accounts"]);
  });
  it("leaves out connected products and other providers", () => {
    const done = new Set(["tiktok_ads"]);
    expect(tiktokStepsLeft(cards, (id) => done.has(id)).map((s) => s.name)).toEqual(["TikTok", "TikTok comments"]);
  });
  it("is empty when one card's own button would do", () => {
    const done = new Set(["tiktok_ads", "tiktok"]);
    expect(tiktokStepsLeft(cards, (id) => done.has(id))).toEqual([]);
    expect(tiktokStepsLeft([{ id: "tiktok", name: "TikTok" }], () => false)).toEqual([]);
  });
  it("skips a product that is not offered yet", () => {
    const soon = cards.map((c) => (c.id === "tiktok_accounts" ? { ...c, comingSoon: true } : c));
    expect(tiktokStepsLeft(soon, () => false).map((s) => s.id)).toEqual(["tiktok_ads", "tiktok"]);
  });
});

describe("joinNames", () => {
  it("reads like a sentence", () => {
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B and C");
  });
});
