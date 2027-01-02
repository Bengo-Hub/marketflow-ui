import { describe, expect, it } from "vitest";
import type { TikTokCreatorInfo } from "@/lib/api/publishing";
import { emptyTikTokDraft, tiktokDisclosureLabel, tiktokOptions, tiktokProblem, withTikTokDefaults } from "./tiktok-post";

const info: TikTokCreatorInfo = {
  nickname: "Duka",
  username: "duka",
  avatar_url: "",
  privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
  comment_disabled: false,
  duet_disabled: true,
  stitch_disabled: false,
  max_video_post_duration_sec: 60,
};

describe("withTikTokDefaults", () => {
  it("starts on Everyone with comments ticked, duet and stitch off", () => {
    expect(withTikTokDefaults(emptyTikTokDraft, info)).toMatchObject({
      privacy: "PUBLIC_TO_EVERYONE",
      allowComment: true,
      allowDuet: false,
      allowStitch: false,
      disclose: false,
    });
  });
  it("takes the account's first audience when Everyone is not offered", () => {
    expect(withTikTokDefaults(emptyTikTokDraft, { ...info, privacy_level_options: ["SELF_ONLY"] }).privacy).toBe("SELF_ONLY");
  });
  it("keeps what the person chose", () => {
    const d = withTikTokDefaults({ ...emptyTikTokDraft, privacy: "SELF_ONLY", allowComment: false }, info);
    expect(d).toMatchObject({ privacy: "SELF_ONLY", allowComment: false });
  });
  it("leaves the audience empty until the account has loaded", () => {
    expect(withTikTokDefaults(emptyTikTokDraft, undefined).privacy).toBe("");
  });
});

describe("tiktokProblem", () => {
  it("needs an audience", () => {
    expect(tiktokProblem(emptyTikTokDraft, info, 20, true)).toMatch(/Choose who can see/);
  });
  it("waits for the creator info", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "SELF_ONLY" }, undefined, 20, true)).toMatch(/load/);
  });
  it("refuses a video longer than the creator may post", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "SELF_ONLY" }, info, 90, true)).toMatch(/60 seconds/);
  });
  it("refuses an audience the creator cannot use", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "FOLLOWER_OF_CREATOR" }, info, 20, true)).toMatch(/cannot use/);
  });
  it("needs a disclosure type once disclosure is on", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "PUBLIC_TO_EVERYONE", disclose: true }, info, 20, true)).toMatch(/promotes/);
  });
  it("never lets branded content be private", () => {
    const d = { ...emptyTikTokDraft, privacy: "SELF_ONLY" as const, disclose: true, brandContent: true };
    expect(tiktokProblem(d, info, 20, true)).toMatch(/cannot be private/);
  });
  it("keeps every choice while TikTok has not finished its check: the video waits in the TikTok inbox", () => {
    const unaudited: TikTokCreatorInfo = { ...info, privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"], unaudited: true, note: "goes to your Inbox" };
    const d = { ...emptyTikTokDraft, privacy: "PUBLIC_TO_EVERYONE" as const, disclose: true, brandContent: true };
    expect(tiktokProblem(d, unaudited, 20, true)).toBeNull();
    expect(tiktokProblem({ ...d, privacy: "SELF_ONLY" }, unaudited, 20, true)).toMatch(/cannot be private/);
  });
  it("after the audit takes the creator's audiences and public branded content", () => {
    const audited: TikTokCreatorInfo = { ...info, privacy_level_options: ["PUBLIC_TO_EVERYONE", "FOLLOWER_OF_CREATOR", "SELF_ONLY"] };
    const d = { ...emptyTikTokDraft, privacy: "FOLLOWER_OF_CREATOR" as const, disclose: true, brandContent: true };
    expect(tiktokProblem(d, audited, 20, true)).toBeNull();
    expect(tiktokOptions(d, audited)).toMatchObject({ privacy_level: "FOLLOWER_OF_CREATOR", brand_content: true });
  });
  it("needs the consent", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "SELF_ONLY" }, info, 20, false)).toMatch(/Agree/);
  });
  it("passes a complete choice", () => {
    expect(tiktokProblem({ ...emptyTikTokDraft, privacy: "PUBLIC_TO_EVERYONE" }, info, 20, true)).toBeNull();
  });
});

describe("tiktokOptions", () => {
  it("never sends an interaction the creator turned off", () => {
    const o = tiktokOptions({ ...emptyTikTokDraft, privacy: "PUBLIC_TO_EVERYONE", allowComment: true, allowDuet: true }, info);
    expect(o).toEqual({
      privacy_level: "PUBLIC_TO_EVERYONE",
      allow_comment: true,
      allow_duet: false,
      allow_stitch: false,
      brand_organic: false,
      brand_content: false,
    });
  });
  it("drops brand flags when disclosure is off", () => {
    const o = tiktokOptions({ ...emptyTikTokDraft, privacy: "PUBLIC_TO_EVERYONE", brandOrganic: true }, info);
    expect(o.brand_organic).toBe(false);
  });
});

describe("tiktokDisclosureLabel", () => {
  it("names the label TikTok shows", () => {
    expect(tiktokDisclosureLabel({ ...emptyTikTokDraft, disclose: true, brandOrganic: true })).toMatch(/Promotional content/);
    expect(tiktokDisclosureLabel({ ...emptyTikTokDraft, disclose: true, brandContent: true })).toMatch(/Paid partnership/);
    expect(tiktokDisclosureLabel(emptyTikTokDraft)).toBeNull();
  });
});
