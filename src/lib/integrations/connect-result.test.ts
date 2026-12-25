import { describe, expect, it } from "vitest";
import { connectErrorHelp, connectErrorText, googleBusinessConnectedText } from "./connect-result";

describe("connectErrorText", () => {
  it("explains the reasons a Meta connect returns with", () => {
    expect(connectErrorText("meta", "no_pages")).toMatch(/tick at least one Facebook Page/);
    expect(connectErrorText("meta", "cancelled")).toMatch(/cancelled/);
    expect(connectErrorText("meta", "state_expired")).toMatch(/expired/);
  });
  it("falls back to a generic message that names the provider", () => {
    expect(connectErrorText("tiktok", "token_exchange_failed")).toMatch(/TikTok/);
    expect(connectErrorText("google", "weird")).toMatch(/Google Calendar/);
  });
  it("explains the reasons a YouTube connect returns with", () => {
    expect(connectErrorText("youtube", "missing_scope")).toMatch(/leave both ticked/);
    expect(connectErrorText("search_console", "account_read_failed")).toMatch(/Search Console sites/);
    expect(connectErrorText("google_ads", "account_read_failed")).toMatch(/^Google Ads did not list/);
    expect(connectErrorText("youtube", "no_channel")).toMatch(/no YouTube channel/);
    expect(connectErrorText("youtube", "token_exchange_failed")).toMatch(/YouTube could not be connected/);
  });
  it("explains the Business Profile connect results", () => {
    expect(connectErrorText("google_business", "no_account")).toMatch(/manages no Business Profile location/);
    expect(connectErrorText("google_business", "missing_scope")).toMatch(/Business Profile permission/);
    expect(connectErrorText("google_business", "gbp_not_approved")).toMatch(/Nothing to do on your side/);
    expect(connectErrorText("google_business", "gbp_api_disabled")).toMatch(/switched off/);
    expect(connectErrorHelp("google_business", "no_account")?.href).toBe("https://business.google.com/create");
    expect(googleBusinessConnectedText("connected", "The Nook")).toMatch(/connected: The Nook\./);
    expect(googleBusinessConnectedText("choose_location", null)).toMatch(/pick the one/);
    expect(googleBusinessConnectedText(null, null)).toBeNull();
  });
  it("returns null when there is no error", () => {
    expect(connectErrorText("meta", null)).toBeNull();
  });
  it("links laypeople to create the missing account", () => {
    expect(connectErrorHelp("google_ads", "no_account")?.href).toBe("https://ads.google.com/home/");
    expect(connectErrorHelp("tiktok", "no_account")?.href).toBe("https://ads.tiktok.com/");
    expect(connectErrorText("tiktok", "no_account")).toContain("shared no ads account");
    expect(connectErrorText("tiktok", "no_account")).toContain("Business Center");
    expect(connectErrorHelp("meta", "no_pages")).toBeNull();
    expect(connectErrorHelp("google_ads", null)).toBeNull();
  });
});
