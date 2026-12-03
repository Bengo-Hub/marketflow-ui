import { describe, expect, it } from "vitest";
import { candidateId, initialSelection, linksFrom, selectedPhotoUrls, tileLabel, toggleSelection, type AssetCandidates } from "./asset-candidates";

function list(urls: Array<[string, string?, boolean?]>): AssetCandidates {
  return {
    candidates: urls.map(([url, brand, pre], i) => ({
      url,
      source: brand ? "brand" : i === 0 ? "offering" : "website",
      brand_image_id: brand,
      preselected: pre ?? i < 2,
    })),
    max: 24,
    preselect: 2,
    limits: { video_photos: 8, video_clips: 4, poster_photos: 4 },
    can_find_more: true,
    not_gathered: [],
  };
}

describe("asset picker selection", () => {
  const data = list([["https://shop.example.com/1.jpg"], ["https://media.example.com/k1?sig=a", "b1"], ["https://shop.example.com/2.jpg"]]);

  it("ticks the server's preselected pictures, at most the form's limit", () => {
    expect(initialSelection(data, 8)).toEqual(["https://shop.example.com/1.jpg", "brand:b1"]);
    expect(initialSelection(data, 1)).toEqual(["https://shop.example.com/1.jpg"]);
    expect(initialSelection(undefined, 8)).toEqual([]);
  });

  it("sends the ticked pictures as photo_urls in list order, then hand links, without repeats", () => {
    const sel = ["https://shop.example.com/2.jpg", "brand:b1"];
    expect(selectedPhotoUrls(data, sel, "https://x.example.com/a.jpg\nnot-a-link https://shop.example.com/2.jpg", 8)).toEqual([
      "https://media.example.com/k1?sig=a",
      "https://shop.example.com/2.jpg",
      "https://x.example.com/a.jpg",
    ]);
    expect(selectedPhotoUrls(data, sel, "", 1)).toEqual(["https://media.example.com/k1?sig=a"]);
  });

  it("keeps a brand picture ticked when its link is renewed", () => {
    const renewed = list([["https://shop.example.com/1.jpg"], ["https://media.example.com/k1?sig=b", "b1"]]);
    const sel = initialSelection(data, 8);
    expect(selectedPhotoUrls(renewed, sel, "", 8)).toEqual(["https://shop.example.com/1.jpg", "https://media.example.com/k1?sig=b"]);
    expect(candidateId(renewed.candidates[1])).toBe("brand:b1");
  });

  it("toggles without passing the limit", () => {
    expect(toggleSelection(["a"], "a", 2)).toEqual([]);
    expect(toggleSelection(["a"], "b", 2)).toEqual(["a", "b"]);
    expect(toggleSelection(["a", "b"], "c", 2)).toEqual(["a", "b"]);
  });

  it("reads only http(s) links", () => {
    expect(linksFrom(" https://a.example.com/1.mp4  ftp://x \n http://b.example.com/2.mp4", 4)).toEqual([
      "https://a.example.com/1.mp4",
      "http://b.example.com/2.mp4",
    ]);
  });
});

describe("tileLabel", () => {
  it("names the business's own social page, fitting or not", () => {
    expect(tileLabel({ source: "social", from: "Your Instagram", fits: true })).toBe("Your Instagram");
    expect(tileLabel({ source: "social", from: "Your Facebook", fits: false })).toBe("Your Facebook");
    expect(tileLabel({ source: "social" })).toBe("Your social pages");
  });
  it("says a fitting website picture fits and keeps labelled sources", () => {
    expect(tileLabel({ source: "website", fits: true })).toBe("Fits this ad");
    expect(tileLabel({ source: "website", fits: false })).toBe("Your website");
    expect(tileLabel({ source: "stock", fits: true })).toBe("Stock photo");
  });
});
