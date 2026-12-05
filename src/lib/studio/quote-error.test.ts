import { describe, expect, it } from "vitest";
import { quoteErrorText } from "./quote-error";

describe("quoteErrorText", () => {
  it("shows a refusal's own words", () => {
    const e = { response: { status: 400, data: { error: "scene 6 needs a storyboard still: make the storyboard first" } } };
    expect(quoteErrorText(e)).toBe("The price can't be worked out yet: scene 6 needs a storyboard still: make the storyboard first");
  });
  it("asks for a change on a refusal without words", () => {
    expect(quoteErrorText({ response: { status: 409, data: {} } })).toMatch(/needs a change/);
  });
  it("asks to retry on an outage", () => {
    expect(quoteErrorText({ response: { status: 503, data: { error: "x" } } })).toMatch(/Try again in a minute/);
    expect(quoteErrorText(new Error("network"))).toMatch(/Try again in a minute/);
  });
});
