import { describe, expect, it } from "vitest";
import { MAX_REPLY } from "@/lib/api/inbox";
import { channelLabel, channelName, maxReplyFor, TIKTOK_MAX_REPLY } from "./channel";

describe("inbox channel", () => {
  it("names every channel", () => {
    expect(channelLabel({ platform: "tiktok", kind: "comment" })).toBe("TikTok comment");
    expect(channelLabel({ platform: "youtube", kind: "comment" })).toBe("YouTube comment");
    expect(channelLabel({ platform: "instagram", kind: "dm" })).toBe("Instagram message");
    expect(channelName(undefined)).toBe("Facebook");
  });

  it("limits TikTok replies to 150 characters", () => {
    expect(maxReplyFor({ platform: "tiktok" })).toBe(TIKTOK_MAX_REPLY);
    expect(maxReplyFor({ platform: "facebook" })).toBe(MAX_REPLY);
  });
});
