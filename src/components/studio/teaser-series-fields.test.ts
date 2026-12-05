import { describe, expect, it } from "vitest";
import { emptyTeaser, teaserInput, waitlistOk } from "./teaser-series-fields";
import { defaultClues } from "@/lib/api/studio-extras";

describe("teaser series", () => {
  it("has a clue ladder that ends with the reveal for 3, 4 and 5 ads", () => {
    for (const n of [3, 4, 5]) {
      const clues = defaultClues(n);
      expect(clues).toHaveLength(n);
      expect(clues[n - 1]).toMatch(/^The reveal/);
      expect(clues[0]).toMatch(/question mark/);
    }
  });

  it("sends the series with the owner's lines and empty ones left to the default", () => {
    const d = { ...emptyTeaser(), parts: 3, launch: " 12 December ", waitlist: "", clues: ["A wrapped basket", "", "", "extra"] };
    const body = teaserInput(d, { title: "Hadia launch", offering: { name: "Hadia" }, audiences: ["Brides", "Couples"], language: "en" });
    expect(body.parts).toBe(3);
    expect(body.launch).toBe("12 December");
    expect(body.waitlist_url).toBeUndefined();
    expect(body.clues).toEqual(["A wrapped basket", "", ""]);
    expect(body.audiences).toEqual(["Brides", "Couples"]);
    expect(body.start_at).toMatch(/T/);
  });
});

describe("waitlist link", () => {
  it("is optional, and an https link when given", () => {
    expect(waitlistOk("")).toBe(true);
    expect(waitlistOk("https://example.com/join")).toBe(true);
    expect(waitlistOk("http://example.com")).toBe(false);
    expect(waitlistOk("example.com")).toBe(false);
  });
});
