import { describe, expect, it } from "vitest";
import { AUDIO_MODES, videoParts } from "./video-ads";
import type { CreativeVersion } from "./creative";

describe("audio modes", () => {
  it("offers music only first, then music and voice", () => {
    expect(AUDIO_MODES.map((m) => m.value)).toEqual(["music", "music_voice"]);
  });
  it("reads a version's mode; one made before modes has a narrator", () => {
    const v = (metadata: Record<string, unknown>) => ({ id: "v", metadata, copy: {} }) as unknown as CreativeVersion;
    expect(videoParts(v({ audio_mode: "music" })).audioMode).toBe("music");
    expect(videoParts(v({})).audioMode).toBe("music_voice");
  });
});
