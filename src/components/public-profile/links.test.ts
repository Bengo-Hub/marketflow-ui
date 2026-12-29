import { describe, expect, it } from "vitest";
import { findOffering, sameAsLinks } from "./links";

describe("findOffering", () => {
  const list = [{ name: "Arctic Sea", flp_item_code: "376" }, { name: "ARGI+" }];
  it("finds a product by its item code, else by its name", () => {
    expect(findOffering(list, "376")?.name).toBe("Arctic Sea");
    expect(findOffering(list, "argi+")?.name).toBe("ARGI+");
    expect(findOffering(list, ["arctic sea", "376"])?.name).toBe("Arctic Sea");
  });

  it("finds nothing for a product the page does not show", () => {
    expect(findOffering(list, "999")).toBeNull();
    expect(findOffering(list, " ")).toBeNull();
    expect(findOffering(list, undefined)).toBeNull();
  });
});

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
