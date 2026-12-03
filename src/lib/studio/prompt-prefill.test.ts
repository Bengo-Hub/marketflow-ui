import { describe, expect, it } from "vitest";
import { parsePromptPrefill } from "./prompt-prefill";

describe("Studio box prefill", () => {
  it("reads length, presenter, the presenter's description and a written shape", () => {
    const p = parsePromptPrefill(
      "Make a 30-second landscape presenter video ad for Digitika. Presenter: a Kenyan mother, about 32, smart-casual, warm. Show kids coding.",
    );
    expect(p).toEqual({ seconds: 30, presenter: true, actor: "a Kenyan mother, about 32, smart-casual, warm", format: "1920x1080" });
  });

  it("rounds to an offered length and leaves unknowns unset", () => {
    expect(parsePromptPrefill("a 40 sec video about our shop")).toEqual({ seconds: 45 });
    expect(parsePromptPrefill("a poster for our cafe")).toEqual({});
  });
});
