import { describe, expect, it } from "vitest";
import { findProvider, providerCatalog, tenantIntegrations } from "./catalog";

// A Connect button must lead somewhere: LinkedIn has no authorize route in marketflow-api yet, so
// it is shown as coming soon instead of a 404. Google Ads connects since 2026-11-19.
describe("tenant integrations", () => {
  it("marks integrations without an API route as coming soon", () => {
    const soon = tenantIntegrations.filter((i) => i.comingSoon).map((i) => i.id).sort();
    expect(soon).toEqual(["linkedin_ads"]);
  });
  it("keeps the working connect flows", () => {
    const live = tenantIntegrations.filter((i) => !i.comingSoon).map((i) => i.id).sort();
    expect(live).toEqual(["google_ads", "google_business", "google_calendar", "google_search_console", "meta_ads", "tiktok", "tiktok_accounts", "tiktok_ads", "youtube"]);
  });
  it("connects TikTok posting through its own route, apart from TikTok for Business", () => {
    const posting = tenantIntegrations.find((i) => i.id === "tiktok");
    expect(posting?.authorizePath).toBe("/api/v1/integrations/tiktok-creator/authorize");
    expect(posting?.requiresPlatformConfig).toBe("tiktok");
  });
  it("connects TikTok comments through the Accounts API route, shown only once the platform settings exist", () => {
    const comments = tenantIntegrations.find((i) => i.id === "tiktok_accounts");
    expect(comments?.authorizePath).toBe("/api/v1/integrations/tiktok-accounts/authorize");
    expect(comments?.requiresPlatformConfig).toBe("tiktok_accounts");
  });
});

// Every Google Cloud console link opens on MarketFlow's own project, so a set-up step lands on the
// right page in one click (owner, 2026-12-20: "ensure the integrations page all links these direct
// set up links").
describe("set-up links", () => {
  it("lists the Business Profile steps, each on the MarketFlow project", () => {
    const gbp = findProvider("google_business", "oauth");
    const links = [...(gbp?.setupLinks ?? []), ...(gbp?.fields ?? []).flatMap((f) => (f.link ? [f.link] : []))];
    expect(gbp?.setupLinks?.length).toBeGreaterThanOrEqual(7);
    // Every Business Profile API marketflow-api calls has its own enable link.
    for (const api of ["mybusinessaccountmanagement", "mybusinessbusinessinformation", "mybusinessnotifications", "businessprofileperformance", "mybusiness."]) {
      expect(gbp?.setupLinks?.some((l) => l.href.includes(`apis/library/${api}`)), api).toBe(true);
    }
    for (const l of links) expect(l.href).toMatch(/^https:\/\/console\.cloud\.google\.com\/.+[?&]project=marketflow-os$/);
  });
  it("opens every Google console docs link on the project", () => {
    const google = providerCatalog.flatMap((c) => c.providers).filter((p) => p.docsUrl?.includes("console.cloud.google.com"));
    expect(google.length).toBeGreaterThan(0);
    for (const p of google) expect(p.docsUrl).toContain("project=marketflow-os");
  });
});

describe("Google OAuth clients", () => {
  it("let YouTube and Business Profile reuse the Google Ads client, never Ads itself", () => {
    const all = providerCatalog.flatMap((c) => c.providers);
    const clientField = (type: string, key: string) => all.find((x) => x.type === type)?.fields.find((f) => f.key === key);
    for (const type of ["youtube", "google_business"]) {
      expect(clientField(type, "client_id")?.required, type).toBeFalsy();
      expect(clientField(type, "client_secret")?.required, type).toBeFalsy();
      expect(clientField(type, "client_id")?.help, type).toContain("Google Ads");
    }
    expect(clientField("google_ads", "client_id")?.required).toBe(true);
    expect(clientField("google_calendar", "client_id")?.required).toBe(true);
  });
  it("share the same first steps and a prefilled MarketFlow redirect", () => {
    for (const type of ["google_ads", "google_calendar", "youtube", "google_business"]) {
      const p = providerCatalog.flatMap((c) => c.providers).find((x) => x.type === type);
      expect(p?.setupLinks?.[0]?.href, type).toContain("apis/credentials");
      const redirect = p?.fields.find((f) => f.key === "redirect_url");
      expect(redirect?.default, type).toMatch(/^https:\/\/.+\/api\/v1\/integrations\/.+\/callback$/);
      expect(redirect?.link?.href, type).toContain("apis/credentials");
    }
  });
});

describe("publishing switches", () => {
  it("has a switch for every platform marketflow-api posts to", () => {
    const sw = providerCatalog.flatMap((c) => c.providers).find((p) => p.type === "publishing" && p.id === "switches");
    const keys = (sw?.fields ?? []).map((f) => f.key);
    for (const platform of ["facebook", "instagram", "tiktok", "youtube", "google_business"]) {
      expect(keys, platform).toContain(`${platform}_enabled`);
    }
  });
});
