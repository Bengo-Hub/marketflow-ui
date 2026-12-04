import { describe, expect, it } from "vitest";
import { clipProblem, itemState, spaceLine } from "./clip-upload";

const rules = { max_seconds: 30, max_mb: 200 };
const file = (name: string, type: string, mb: number) => ({ name, type, size: mb * 1024 * 1024 });

describe("clipProblem", () => {
  it("accepts a short phone clip of a known type", () => {
    expect(clipProblem(file("IMG_1.MOV", "video/quicktime", 40), 29, rules)).toBe("");
    expect(clipProblem(file("clip.webm", "", 10), 12, rules)).toBe("");
  });
  it("refuses a long, big, unreadable or odd clip with the reason", () => {
    expect(clipProblem(file("a.mp4", "video/mp4", 10), 45, rules)).toContain("45 seconds");
    expect(clipProblem(file("a.mp4", "video/mp4", 300), 10, rules)).toContain("200 MB");
    expect(clipProblem(file("a.mp4", "video/mp4", 10), Number.NaN, rules)).toContain("could not be read");
    expect(clipProblem(file("a.avi", "video/x-msvideo", 10), 10, rules)).toContain("MP4, MOV or WebM");
  });
});

describe("space words", () => {
  it("names the plan's space when there is a limit", () => {
    expect(spaceLine({ used_mb: 120, limit_mb: 500 })).toBe("Your uploads take 120 MB of your plan's 500 MB.");
    expect(spaceLine({ used_mb: 120, limit_mb: -1 })).toBe("Your uploads take 120 MB.");
  });
  it("says what happens to each upload", () => {
    const base = { kind: "clip" as const, id: "1", bytes: 1, keep: false, in_use: false };
    expect(itemState({ ...base, keep: true, used_at: "x" }, true)).toBe("Kept");
    expect(itemState({ ...base, in_use: true, used_at: "x" }, true)).toBe("In use");
    expect(itemState({ ...base, used_at: "x" }, true)).toContain("deleted first");
    expect(itemState(base, true)).toBe("Not used yet");
  });
});
