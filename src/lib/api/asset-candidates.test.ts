import { describe, expect, it } from "vitest";
import {
  candidateId,
  clipLength,
  initialSelection,
  isClip,
  linksFrom,
  selectedClipUrls,
  selectedPhotoUrls,
  shownCandidates,
  tickedClips,
  tileLabel,
  toggleSelection,
  withinLimits,
  type AssetCandidates,
} from "./asset-candidates";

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

describe("clips in the picker", () => {
  const data: AssetCandidates = {
    candidates: [
      { url: "https://p.example.com/a.jpg", source: "official", preselected: true, fits: true },
      { url: "https://p.example.com/c1.mp4", source: "flp_pool", kind: "clip", duration_s: 14.2, preselected: true, fits: true },
      { url: "https://p.example.com/b.jpg", source: "flp_pool", preselected: true, fits: true },
      { url: "https://p.example.com/c2.mp4", source: "flp_pool", kind: "clip", duration_s: 66.8, preselected: false },
    ],
    max: 24,
    preselect: 4,
    limits: { video_photos: 8, video_clips: 4, poster_photos: 4 },
    can_find_more: false,
    not_gathered: [],
  };

  it("hides clips from a form that takes none and shows them on a video ad", () => {
    expect(shownCandidates(data, 0).map((c) => c.url)).toEqual(["https://p.example.com/a.jpg", "https://p.example.com/b.jpg"]);
    expect(shownCandidates(data, 4)).toHaveLength(4);
  });

  it("ticks preselected clips only where clips are taken, each kind within its own limit", () => {
    expect(initialSelection(data, 8)).toEqual(["https://p.example.com/a.jpg", "https://p.example.com/b.jpg"]);
    expect(initialSelection(data, 8, 4)).toEqual(["https://p.example.com/a.jpg", "https://p.example.com/c1.mp4", "https://p.example.com/b.jpg"]);
    expect(initialSelection(data, 1, 1)).toEqual(["https://p.example.com/a.jpg", "https://p.example.com/c1.mp4"]);
  });

  it("sends ticked clips as footage and never as photos", () => {
    const sel = ["https://p.example.com/a.jpg", "https://p.example.com/c2.mp4", "https://p.example.com/c1.mp4"];
    expect(selectedPhotoUrls(data, sel, "", 8)).toEqual(["https://p.example.com/a.jpg"]);
    expect(selectedClipUrls(data, sel, "https://x.example.com/own.mp4", 4)).toEqual([
      "https://p.example.com/c1.mp4",
      "https://p.example.com/c2.mp4",
      "https://x.example.com/own.mp4",
    ]);
    expect(selectedClipUrls(data, sel, "", 1)).toEqual(["https://p.example.com/c1.mp4"]);
  });

  it("counts clips against the clip limit and pictures against the picture limit", () => {
    const one = ["https://p.example.com/c1.mp4"];
    expect(toggleSelection(one, "https://p.example.com/c2.mp4", 8, data, 1)).toEqual(one);
    expect(toggleSelection(one, "https://p.example.com/a.jpg", 1, data, 1)).toEqual([...one, "https://p.example.com/a.jpg"]);
    expect(tickedClips(data, ["https://p.example.com/a.jpg", ...one])).toBe(1);
  });

  it("keeps a saved choice within both limits", () => {
    expect(withinLimits(data, ["gone", "https://p.example.com/c1.mp4", "https://p.example.com/c2.mp4"], 8, 1)).toEqual(["https://p.example.com/c1.mp4"]);
  });

  it("writes a clip's length and labels the shared pool", () => {
    expect(clipLength(14.2)).toBe("0:14");
    expect(clipLength(66.8)).toBe("1:07");
    expect(clipLength(undefined)).toBe("");
    expect(isClip(data.candidates[1])).toBe(true);
    expect(tileLabel({ source: "flp_pool", fits: true })).toBe("Forever resource");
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
