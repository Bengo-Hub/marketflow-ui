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

  it("cuts a tag at 256 characters and keeps a click id whole or not at all", () => {
    expect(visitAttribution(`utm_content=${"a".repeat(400)}`).utm_content).toHaveLength(256);
    expect(visitAttribution(`fbclid=${"a".repeat(400)}`).fbclid).toHaveLength(400);
    expect(visitAttribution(`fbclid=${"a".repeat(1100)}`)).toEqual({});
  });

  it("is empty without a query", () => {
    expect(visitAttribution("")).toEqual({});
  });
});
