import { describe, expect, it } from "vitest";
import { channelLine } from "./post-plan-channels";

describe("channelLine", () => {
  it("names the rendition and the caption length against the limit", () => {
    expect(
      channelLine({ connected_account_id: "1", platform: "tiktok", display_name: "Loaf", rendition: { kind: "vertical_copy", width: 1080, height: 1920 }, text_length: 120, text_limit: 2200 }),
    ).toBe("Loaf: as its 9:16 copy (1080 x 1920), caption 120 of 2200");
    expect(channelLine({ connected_account_id: "2", platform: "facebook", display_name: "Loaf Page", text_length: 40 })).toBe(
      "Loaf Page: as made, caption 40 characters",
    );
  });
});
