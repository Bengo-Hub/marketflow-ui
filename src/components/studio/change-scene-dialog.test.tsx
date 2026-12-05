import { describe, expect, it } from "vitest";
import { changeCostText, changeTiles } from "@/components/studio/change-scene-dialog";
import { tileLabel } from "@/lib/api/asset-candidates";

describe("change this scene", () => {
  it("shows the shared resources first, without repeats", () => {
    const tiles = changeTiles(
      [{ url: "https://p/mpesa.jpg", source: "shared_pool", preselected: false }],
      [
        { url: "https://p/gift.jpg", source: "offering", preselected: true },
        { url: "https://p/mpesa.jpg", source: "shared_pool", preselected: false },
      ],
    );
    expect(tiles.map((t) => t.url)).toEqual(["https://p/mpesa.jpg", "https://p/gift.jpg"]);
    expect(tileLabel(tiles[0])).toBe("Shared resource");
  });

  it("prices in credits for a business and in USD for the platform only", () => {
    expect(changeCostText({ stage: "storyboard", credits: 1 }, false)).toBe("1 credit, for the new picture.");
    expect(changeCostText({ stage: "video", credits: 7, cost_usd: 0.42 }, false)).toContain("7 credits");
    expect(changeCostText({ stage: "video", credits: 7, cost_usd: 0.42 }, true)).toContain("USD 0.42");
    expect(changeCostText({ stage: "video", credits: 7 }, true)).toContain("7 credits");
    expect(changeCostText({ stage: "storyboard", credits: 0 }, false)).toMatch(/^Free/);
  });
});
