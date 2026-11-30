import { describe, expect, it } from "vitest";
import { countRows, humanField, youtubeLink } from "./google-assets";

describe("countRows", () => {
  it("orders known fields for reading and counts ours with Google's against the limit", () => {
    const rows = countRows({
      HEADLINE: { ours: 5, google: 0, limit: 15 },
      YOUTUBE_VIDEO: { ours: 3, google: 2, limit: 15 },
      SQUARE_MARKETING_IMAGE: { ours: 12, google: 8, limit: 20 },
    });
    expect(rows.map((r) => r.label)).toEqual(["Videos", "Square images", "Headlines"]);
    expect(rows[0]).toMatchObject({ ours: 3, google: 2, total: 5, text: "5 of 15", full: false });
    expect(rows[1]).toMatchObject({ total: 20, text: "20 of 20", full: true });
  });

  it("keeps a field it does not know, named in plain words, and tolerates gaps", () => {
    const rows = countRows({ CALL_TO_ACTION_SELECTION: { ours: 1, google: 0, limit: 0 } });
    expect(rows[0]).toMatchObject({ label: "Call to action selection", text: "1", full: false });
    expect(countRows(undefined)).toEqual([]);
  });
});

describe("helpers", () => {
  it("names fields and links videos", () => {
    expect(humanField("LANDSCAPE_LOGO")).toBe("Landscape logo");
    expect(youtubeLink("abc_123")).toBe("https://youtu.be/abc_123");
  });
});
