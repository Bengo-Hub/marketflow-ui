import { describe, expect, it } from "vitest";
import type { VideoShare } from "@/lib/api/video-shares";
import {
  groupShares,
  looksLikeShareCode,
  revokeLabel,
  sharedByLabel,
  shareStatusLabel,
  shareTone,
  untilLabel,
  validateVideoSharing,
  VIDEO_SHARING_DEFAULT,
} from "./video-shares";

const share = (over: Partial<VideoShare>): VideoShare => ({
  id: "1",
  direction: "request",
  status: "pending",
  side: "target",
  source: "Codevertex",
  needs_video: false,
  can_decide: false,
  can_revoke: true,
  created_at: "2026-12-01T09:00:00Z",
  ...over,
});

describe("video shares", () => {
  it("knows a share code from a username", () => {
    expect(looksLikeShareCode("VS-7KQ4-X9PM")).toBe(true);
    expect(looksLikeShareCode("vs 7kq4 x9pm")).toBe(true);
    expect(looksLikeShareCode("codevertex")).toBe(false);
    // 0, O, 1 and I are never in a code.
    expect(looksLikeShareCode("VS-0KQ4-X9PM")).toBe(false);
  });

  it("names the owner of a shared video", () => {
    expect(sharedByLabel({ source: "Codevertex" })).toBe("Shared by Codevertex");
    expect(sharedByLabel({ source: "" })).toBe("Shared by another business");
  });

  it("says who answers a waiting share", () => {
    expect(shareStatusLabel(share({ can_decide: true }))).toBe("Waiting for your answer");
    expect(shareStatusLabel(share({ can_decide: true, direction: "offer" }))).toBe("Offered to you");
    expect(shareStatusLabel(share({}))).toBe("Waiting for their answer");
    expect(shareStatusLabel(share({ status: "active" }))).toBe("Shared");
    expect(shareStatusLabel(share({ status: "cancelled" }))).toBe("Withdrawn");
  });

  it("labels the stop button by state and side", () => {
    expect(revokeLabel(share({ status: "active" }))).toBe("Stop sharing");
    expect(revokeLabel(share({}))).toBe("Withdraw");
    expect(revokeLabel(share({ can_decide: true }))).toBeNull();
    expect(revokeLabel(share({ status: "open" }))).toBe("Close code");
    expect(revokeLabel(share({ status: "ended", can_revoke: false }))).toBeNull();
  });

  it("groups a list for the panels", () => {
    const g = groupShares([
      share({ id: "a", can_decide: true }),
      share({ id: "b" }),
      share({ id: "c", status: "active" }),
      share({ id: "d", status: "open" }),
      share({ id: "e", status: "ended" }),
    ]);
    expect(g.toAnswer.map((s) => s.id)).toEqual(["a"]);
    expect(g.waiting.map((s) => s.id)).toEqual(["b"]);
    expect(g.live.map((s) => s.id)).toEqual(["c"]);
    expect(g.codes.map((s) => s.id)).toEqual(["d"]);
  });

  it("checks the platform sharing setting", () => {
    expect(validateVideoSharing("")).toBeNull();
    expect(validateVideoSharing(VIDEO_SHARING_DEFAULT)).toBeNull();
    expect(validateVideoSharing('{"mode":"open"}')).toBeNull();
    expect(validateVideoSharing('{"pairs":["codevertex>*"]}')).toBeNull();
    expect(validateVideoSharing("[]")).toMatch(/JSON object/);
    expect(validateVideoSharing('{"mode":"everyone"}')).toMatch(/mode/);
    expect(validateVideoSharing('{"similar":["retail"]}')).toMatch(/similar/);
    expect(validateVideoSharing('{"pairs":["codevertex"]}')).toMatch(/pairs/);
    expect(validateVideoSharing('{"share_days":0}')).toMatch(/share_days/);
  });

  it("gives tones and end dates", () => {
    expect(shareTone("active")).toBe("success");
    expect(shareTone("pending")).toBe("warning");
    expect(shareTone("revoked")).toBe("danger");
    expect(shareTone("expired")).toBe("neutral");
    expect(untilLabel("2026-12-31T10:00:00Z")).toMatch(/^Until 31 Dec 2026$/);
    expect(untilLabel(undefined)).toBe("");
    expect(untilLabel("nope")).toBe("");
  });
});
