import { describe, expect, it } from "vitest";
import { mergeChanges, needsOwner, type OptimiserChange } from "./optimiser";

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

  it("puts approvals and manual steps with the owner", () => {
    expect(needsOwner(change({ status: "manual" }))).toBe(true);
    expect(needsOwner(change({ status: "pending" }))).toBe(true);
    expect(needsOwner(change({ status: "failed" }))).toBe(false);
  });
});
