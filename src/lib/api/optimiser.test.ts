import { describe, expect, it } from "vitest";
import { approveText, canDelete, canRetry, changeLabel, mediaItem, mergeChanges, needsOwner, scoreText, scoreTrend, type OptimiserChange } from "./optimiser";

describe("optimisation score trend", () => {
  it("reads the latest score and its change against the point a week back", () => {
    const pts = [
      { d: "2026-11-20", s: 0.9 },
      { d: "2026-11-24", s: 0.95 },
      { d: "2026-12-01", s: 0.974 },
    ];
    const t = scoreTrend(pts);
    expect(t?.latest).toBeCloseTo(97.4, 5);
    expect(t?.weekChange).toBe(2.4);
    expect(scoreText(pts)).toBe("97.4%, up 2.4 points on the week");
    expect(scoreText([{ d: "2026-12-01", s: 0.5 }])).toBe("50.0%");
    expect(scoreText(undefined)).toBe("");
  });
});

const change = (over: Partial<OptimiserChange>): OptimiserChange => ({
  id: "x",
  at: "2026-11-30T10:00:00Z",
  platform: "google",
  connected_account_id: "a",
  kind: "google_exclusions",
  key: "k",
  title: "t",
  changes_spend: false,
  status: "applied",
  can_undo: false,
  ...over,
});

describe("mergeChanges", () => {
  it("shows each change once, the account-wide ones included, newest try first", () => {
    const campaign = [change({ id: "1", key: "lead_page", campaign_id: "7", at: "2026-11-30T09:00:00Z" })];
    const account = [
      change({ id: "1", key: "lead_page", campaign_id: "7", at: "2026-11-30T09:00:00Z" }),
      change({ id: "2", key: "exclusions", at: "2026-11-30T08:00:00Z", last_at: "2026-11-30T12:00:00Z" }),
      change({ id: "3", key: "other_campaign", campaign_id: "8" }),
    ];
    const got = mergeChanges(campaign, account);
    expect(got.map((c) => c.id)).toEqual(["2", "1"]);
  });

  it("folds records of one issue by group", () => {
    const got = mergeChanges(
      [],
      [change({ id: "a", key: "google_exclusions:app:all", group: "google_exclusions", last_at: "2026-12-01T09:00:00Z" }), change({ id: "b", key: "google_exclusions:app:69500", group: "google_exclusions" })],
    );
    expect(got.map((c) => c.id)).toEqual(["a"]);
  });

  it("offers Try again and Delete only where they apply", () => {
    expect(canRetry(change({ status: "failed" }))).toBe(true);
    expect(canRetry(change({ status: "applied" }))).toBe(false);
    expect(canDelete(change({ status: "dismissed" }))).toBe(true);
    expect(canDelete(change({ status: "applied", can_undo: true }))).toBe(false);
    expect(canDelete(change({ status: "pending" }))).toBe(false);
  });

  it("puts approvals and manual steps with the owner", () => {
    expect(needsOwner(change({ status: "manual" }))).toBe(true);
    expect(needsOwner(change({ status: "pending" }))).toBe(true);
    expect(needsOwner(change({ status: "failed" }))).toBe(false);
  });

  it("says a video Google is preparing is on its way, not approved", () => {
    expect(changeLabel(change({ kind: "google_ad_video", status: "approved" }))).toBe("On its way");
    expect(changeLabel(change({ kind: "google_ad_video", status: "applied" }))).toBe("Done");
    expect(changeLabel(change({ status: "approved" }))).toBe("Approved");
  });
});

describe("approveText and mediaItem", () => {
  it("shows the server's label on Approve, else Approve", () => {
    expect(approveText(change({ status: "pending", kind: "google_images_share", approve_label: "Copy 4 pictures to my Brand images" }))).toBe(
      "Copy 4 pictures to my Brand images",
    );
    expect(approveText(change({ status: "pending", approve_label: "  " }))).toBe("Approve");
    expect(approveText(change({ status: "pending" }))).toBe("Approve");
  });

  it("tells a YouTube video from a picture", () => {
    expect(mediaItem({ url: "", label: "youtu.be/dQw4w9WgXcQ" })).toEqual({ kind: "video", href: "https://youtu.be/dQw4w9WgXcQ", label: "youtu.be/dQw4w9WgXcQ" });
    expect(mediaItem({ url: "https://tpc.googlesyndication.com/a.jpg", label: "Square" })).toEqual({ kind: "image", href: "https://tpc.googlesyndication.com/a.jpg", label: "Square" });
  });
});
