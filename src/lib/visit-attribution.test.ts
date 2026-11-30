import { describe, expect, it } from "vitest";
import { visitAttribution } from "./visit-attribution";

describe("visitAttribution", () => {
  it("keeps the utm tags and click ids, drops empty and unknown keys", () => {
    expect(visitAttribution("?utm_source=tiktok&utm_medium=social&utm_campaign=ad-1234&ttclid=tt1&utm_term=&ref=x")).toEqual({
      utm_source: "tiktok",
      utm_medium: "social",
      utm_campaign: "ad-1234",
      ttclid: "tt1",
    });
  });

  it("caps each value at 256 characters", () => {
    expect(visitAttribution(`utm_content=${"a".repeat(400)}`).utm_content).toHaveLength(256);
  });

  it("is empty without a query", () => {
    expect(visitAttribution("")).toEqual({});
  });
});
