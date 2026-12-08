import { describe, expect, it } from "vitest";
import { sameAsLinks } from "./links";

describe("sameAsLinks", () => {
  it("lists the connected social profiles once, https only, never the website", () => {
    expect(
      sameAsLinks({
        facebook: "https://www.facebook.com/123",
        instagram: "https://www.instagram.com/loaf",
        tiktok: "javascript:alert(1)",
        youtube: "http://www.youtube.com/@loaf",
        website: "https://loaf.example.com",
        linkedin: "https://www.facebook.com/123",
      }),
    ).toEqual(["https://www.facebook.com/123", "https://www.instagram.com/loaf"]);
  });

  it("is empty without socials", () => {
    expect(sameAsLinks(undefined)).toEqual([]);
  });
});
