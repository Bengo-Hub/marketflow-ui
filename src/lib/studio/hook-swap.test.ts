import { describe, expect, it } from "vitest";
import { openWithHook, opensWith, rankedHooks } from "./hook-swap";

describe("openWithHook", () => {
  it("replaces the first sentence and keeps the voice tags and the rest", () => {
    expect(openWithHook("[warm] Dry skin after work? Shea lotion, KES 850.", "Why does your skin crack in July?")).toBe(
      "[warm] Why does your skin crack in July? Shea lotion, KES 850.",
    );
  });
  it("ends a hook without a mark with a full stop", () => {
    expect(openWithHook("Dry skin? Try this.", "Soft skin by Friday")).toBe("Soft skin by Friday. Try this.");
  });
  it("handles a one-sentence voice-over and an empty hook", () => {
    expect(openWithHook("Dry skin", "New hook!")).toBe("New hook!");
    expect(openWithHook("Dry skin? Try this.", "  ")).toBe("Dry skin? Try this.");
  });
});

describe("rankedHooks and opensWith", () => {
  it("ranks best first and drops empty hooks", () => {
    const base = { stop: 0, curiosity: 0, clarity: 0, honesty: 1, source: "model" };
    const got = rankedHooks([
      { ...base, hook: "a", score: 0.4 },
      { ...base, hook: " ", score: 0.9 },
      { ...base, hook: "b", score: 0.8 },
    ]);
    expect(got.map((h) => h.hook)).toEqual(["b", "a"]);
  });
  it("knows which hook the voice-over opens on", () => {
    expect(opensWith("[warm] Dry skin after work? Try this.", "Dry skin after work?")).toBe(true);
    expect(opensWith("Try this.", "Dry skin after work?")).toBe(false);
  });
});
