import { describe, expect, it } from "vitest";
import { moodChoice, moodFor } from "./music-mood";

describe("music mood", () => {
  it("shows a plain mood as picked and the writer's own words as the writer's pick", () => {
    expect(moodChoice(" Calm ")).toBe("calm");
    expect(moodChoice("warm, light acoustic")).toBe("");
    expect(moodChoice(undefined)).toBe("");
  });

  it("saves the picked mood, or goes back to the writer's", () => {
    expect(moodFor("tense", "warm, light acoustic")).toBe("tense");
    expect(moodFor("", "warm, light acoustic")).toBe("warm, light acoustic");
    expect(moodFor("", "  ")).toBeUndefined();
  });
});
