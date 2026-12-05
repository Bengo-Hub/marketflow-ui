import { describe, expect, it } from "vitest";
import type { CreativeBrief } from "@/lib/api/creative";
import { briefRequest, planIsPresenter, planIsVideo, planMedia, planPosterTier, posterPromptDefault, shortHeadline } from "./brief-choices";

const brief = (over: Partial<CreativeBrief> = {}): CreativeBrief => ({
  id: "b1",
  tenant_id: "t1",
  title: "Ad",
  objective: "leads",
  language: "en",
  status: "active",
  created_at: "",
  updated_at: "",
  ...over,
});

describe("plan choices", () => {
  it("reads the chosen option, else the Manager quote's recommended one", () => {
    expect(planMedia({ plan: { option: { tier: "poster_premium" }, recommended: true } })).toBe("poster_premium");
    expect(planMedia({ plan: { recommended: { tier: "template_video_30s" } } })).toBe("template_video_30s");
    // Copy only has no media tier.
    expect(planMedia({ plan: { option: { label: "Copy only" } } })).toBeUndefined();
    expect(planMedia(undefined)).toBeUndefined();
  });

  it("opens the video form for a video plan and keeps the poster quality and presenter", () => {
    expect(planIsVideo({ plan: { option: { tier: "template_video_30s" } } })).toBe(true);
    expect(planIsVideo({ plan: { option: { tier: "presenter_30s" } } })).toBe(true);
    expect(planIsVideo({ plan: { option: { tier: "poster" } } })).toBe(false);
    expect(planPosterTier({ plan: { option: { tier: "poster_premium" } } })).toBe("premium");
    expect(planPosterTier({ plan: { option: { tier: "motion_poster_5s" } } })).toBeUndefined();
    expect(planIsPresenter({ plan: { option: { tier: "presenter_30s" } } })).toBe(true);
    expect(planIsPresenter({ plan: { option: { tier: "template_video_30s" } } })).toBe(false);
  });
});

describe("poster defaults", () => {
  it("keeps the headline short", () => {
    expect(shortHeadline("Gift list plus cash funds (honeymoon, home deposit, school fees) with a target and progress bar")).toBe(
      "Gift list plus cash funds",
    );
    expect(shortHeadline("Aloe Vera Gel 1 litre")).toBe("Aloe Vera Gel 1 litre");
    expect(shortHeadline("Weekend sale - 20% off everything")).toBe("Weekend sale");
    const long = shortHeadline("Premium handmade shea butter body lotion for very dry skin and cracked heels");
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long).toBe("Premium handmade shea butter body lotion");
  });

  it("says the offering once and shows people for a service", () => {
    const same = "Gift list plus cash funds (honeymoon, home deposit, school fees)";
    const p = posterPromptDefault(brief({ offering: { name: same, description: same, type: "SERVICE" } }));
    expect(p.split(same).length).toBe(2);
    expect(p).toContain("Real local people using it");
    expect(p).not.toContain("product photo on a simple background");
    expect(posterPromptDefault(brief({ offering: { name: "Aloe gel", type: "GOODS" } }))).toContain("product photo");
  });

  it("starts from the owner's own words when the brief keeps them", () => {
    const b = brief({ offering: { name: "Hadia registry", type: "SERVICE" }, metadata: { request: "A ruracio poster for relatives abroad" } });
    expect(briefRequest(b.metadata)).toBe("A ruracio poster for relatives abroad");
    const p = posterPromptDefault(b);
    expect(p.startsWith("A ruracio poster for relatives abroad. Hadia registry.")).toBe(true);
    expect(posterPromptDefault(brief({ offering: { name: "Hadia registry" }, metadata: { request: "Hadia registry for a wedding" } }))).toMatch(
      /^Hadia registry for a wedding\. A clean/,
    );
    expect(posterPromptDefault(brief())).toBe("");
  });
});
