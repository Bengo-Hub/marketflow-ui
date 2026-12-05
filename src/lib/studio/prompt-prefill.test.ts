import { describe, expect, it } from "vitest";
import { parsePromptPrefill, videoPrefillFor } from "./prompt-prefill";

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

describe("handoff prefill", () => {
  it("starts the video form from what a Team, chat or WhatsApp handoff kept on the brief", () => {
    const p = videoPrefillFor("brief-x", {
      request: "Make a vertical video ad for our POS",
      video_prefill: { seconds: 45, kind: "presenter", delivery: "ugc", approach: "day-in-the-life", language: "sw" },
    });
    expect(p).toMatchObject({ seconds: 45, kind: "presenter", presenter: true, delivery: "ugc", approach: "day-in-the-life", language: "sw", format: "1080x1920" });
  });

  it("ignores unknown values and an empty brief", () => {
    expect(videoPrefillFor("brief-y", { video_prefill: { kind: "cinema", delivery: "opera", language: "fr" } })).toEqual({
      kind: undefined,
      delivery: undefined,
      language: undefined,
    });
    expect(videoPrefillFor("brief-z", undefined).seconds).toBeUndefined();
  });
});
