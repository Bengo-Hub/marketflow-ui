import { describe, expect, it, vi } from "vitest";
import { DRAFTS_ANCHOR, showNewDraft } from "./show-new-draft";
import { keptChoice, readChoice } from "@/components/studio/asset-picker";

describe("showNewDraft", () => {
  it("scrolls the drafts column into view", () => {
    const el = document.createElement("div");
    el.id = DRAFTS_ANCHOR;
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);
    showNewDraft(document);
    expect(el.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: "start" }));
    el.remove();
  });

  it("does nothing without the drafts column", () => {
    expect(() => showNewDraft(document)).not.toThrow();
  });
});

describe("remembered picture choice", () => {
  it("keeps only pictures still offered, at most max", () => {
    const list = {
      candidates: [
        { url: "https://a/1.jpg", source: "website", preselected: true },
        { url: "https://a/2.jpg", source: "website", preselected: false },
        { url: "x", source: "brand", brand_image_id: "b1", preselected: false },
      ],
    } as Parameters<typeof keptChoice>[0];
    expect(keptChoice(list, ["https://a/2.jpg", "gone", "brand:b1"], 4)).toEqual(["https://a/2.jpg", "brand:b1"]);
    expect(keptChoice(list, ["https://a/2.jpg", "brand:b1"], 1)).toEqual(["https://a/2.jpg"]);
  });

  it("reads a saved choice and ignores junk", () => {
    window.localStorage.setItem("mf:studio-pictures:b-1", JSON.stringify(["https://a/2.jpg"]));
    window.localStorage.setItem("mf:studio-pictures:b-2", "{bad");
    expect(readChoice("b-1")).toEqual(["https://a/2.jpg"]);
    expect(readChoice("b-2")).toBeNull();
    expect(readChoice("b-3")).toBeNull();
  });
});
