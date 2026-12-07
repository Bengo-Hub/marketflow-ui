import { describe, expect, it } from "vitest";
import { canSendSMS, runsOnAdPlatform, type Campaign } from "./campaigns";

const base: Campaign = { id: "c1", name: "Boost", platform: "meta", status: "active", created_at: "2026-11-10T00:00:00Z" };

describe("runsOnAdPlatform", () => {
  it("is true for a boost on a connected ad account", () => {
    expect(runsOnAdPlatform({ ...base, connected_account_id: "acc-1" })).toBe(true);
  });
  it("is true for a campaign carrying a Meta id", () => {
    expect(runsOnAdPlatform({ ...base, meta_campaign_id: "120210000000001" })).toBe(true);
  });
  it("is false for a plain campaign", () => {
    expect(runsOnAdPlatform({ ...base, meta_campaign_id: "", connected_account_id: null })).toBe(false);
    expect(runsOnAdPlatform(undefined)).toBe(false);
  });
});

describe("canSendSMS", () => {
  const sms = { channel: "sms", platform: "marketflow", connected_account_id: null, meta_campaign_id: null };
  it("shows on our own SMS campaign once SMS can be sent", () => {
    expect(canSendSMS(sms, true)).toBe(true);
    expect(canSendSMS(sms, false)).toBe(false);
  });
  it("never shows on a boost or before the campaign is loaded", () => {
    expect(canSendSMS({ ...sms, channel: "paid", platform: "meta", connected_account_id: "a1" }, true)).toBe(false);
    expect(canSendSMS({ ...sms, connected_account_id: "a1" }, true)).toBe(false);
    expect(canSendSMS(undefined, true)).toBe(false);
  });
});
