import { describe, expect, it } from "vitest";
import { describeImport, isBrandImagesRequired, madeByTag, screenshotQuery, type BrandImage } from "./brand-images";

describe("madeByTag", () => {
  const img = (over: Partial<BrandImage>): BrandImage => ({ id: "1", url: "u", content_type: "image/jpeg", width: 1, height: 1, bytes: 1, uploaded_at: "", ...over });
  it("tags a picture Google made with its campaign", () => {
    expect(madeByTag(img({ made_by: "google", campaign_name: "Lead page PMax" }))).toEqual({ tag: "Made by Google", tagDetail: "Lead page PMax" });
    expect(madeByTag(img({ made_by: "google" }))).toEqual({ tag: "Made by Google", tagDetail: undefined });
    expect(madeByTag(img({}))).toEqual({});
  });
  it("says a shared file's link uses no space and where it comes from", () => {
    expect(madeByTag(img({ shared: "featured" }))).toEqual({ tag: "Shared, uses no space", tagDetail: "Featured product picture" });
    expect(madeByTag(img({ shared: "stock" })).tagDetail).toBe("Stock photo");
  });
});

describe("screenshots", () => {
  it("sends the device and the no customer data statement", () => {
    expect(screenshotQuery("auto")).toBe("kind=screenshot&device=&no_customer_data=true");
    expect(screenshotQuery("pos")).toContain("device=pos");
  });
});

describe("website import message", () => {
  const base = { sites: ["https://example.com"], found: 4, added: [], skipped: {}, total: 0, min: 3 };
  const img = { id: "1", url: "", content_type: "image/jpeg", width: 1200, height: 1200, bytes: 1, uploaded_at: "" };
  it("counts what was added and what is left", () => {
    expect(describeImport({ ...base, added: [img, img], total: 2 })).toBe("Added 2 pictures from your website. Upload 1 more to finish.");
    expect(describeImport({ ...base, added: [img], total: 3 })).toBe("Added 1 picture from your website.");
  });
  it("says where on the website the pictures were found", () => {
    const hero = { ...img, from: "Home page, hero" };
    const services = { ...img, from: "Services page" };
    expect(describeImport({ ...base, added: [hero, services, hero], total: 3 })).toBe(
      "Added 3 pictures from your website (Home page, hero; Services page).",
    );
  });
  it("explains why nothing was added", () => {
    expect(describeImport({ ...base, found: 0 })).toMatch(/No pictures were found/);
    expect(describeImport({ ...base, skipped: { too_small: 3 } })).toMatch(/too small/);
    expect(describeImport(base)).toMatch(/No new pictures/);
  });
});

describe("brand images required", () => {
  it("recognises only the server's brand_images_required answer", () => {
    expect(isBrandImagesRequired({ response: { status: 409, data: { code: "brand_images_required", details: { min: 3 } } } })).toBe(true);
    expect(isBrandImagesRequired({ response: { status: 409, data: { code: "conflict" } } })).toBe(false);
    expect(isBrandImagesRequired({ response: { status: 400, data: { code: "brand_images_required" } } })).toBe(false);
    expect(isBrandImagesRequired(new Error("network"))).toBe(false);
    expect(isBrandImagesRequired(undefined)).toBe(false);
  });
});
