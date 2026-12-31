import { apiClient } from "./client";
import type { LockedFeature, Usage } from "./plan-limits";

/**
 * What the ad platforms may do on their own (plan M2): whether Google-made images join Brand
 * images after an approval or straight away, and the Meta and TikTok automatic creative and
 * audience switches. GET and PUT /api/v1/ads-setup/preferences; PUT takes any subset.
 */
export interface AdPreferences {
  google_images_share: "approve" | "auto";
  /** Google's no-spend recommendations: applied on their own with Undo, or approval cards (plan N). */
  google_recommendations: "auto" | "approve";
  meta_advantage_creative: boolean;
  meta_advantage_audience: boolean;
  tiktok_smart_creative: boolean;
  tiktok_smart_targeting: boolean;
  /** Google-first mode: Google gets what I already have and makes the rest; Run ads needs no Studio video for Google. */
  google_first?: boolean;
  /** In Google-first mode, send all my pictures, people in them included. */
  google_first_all_pictures?: boolean;
  /** MarketFlow makes the free set-up steps by itself; undefined while the API does not offer it. */
  auto_setup?: boolean;
  locked?: LockedFeature[];
}

export type GoogleFirstSwitch = "google_first" | "google_first_all_pictures";

/** Google-first mode's switches, shown on the Google settings. */
export const GOOGLE_FIRST_SWITCHES: { key: GoogleFirstSwitch; label: string; help: string }[] = [
  {
    key: "google_first",
    label: "Google-first mode",
    help: "Google gets my texts, pictures, logo, YouTube channel videos, search themes and audience signals and makes the rest. No AI credits are spent on ad assets, and I can run Google ads without a Studio video.",
  },
  {
    key: "google_first_all_pictures",
    label: "Send all my pictures",
    help: "In Google-first mode, all my Brand images and website pictures go to Google, people in them included. Switch this off to keep pictures of people out.",
  },
];

export type AdSwitch = "meta_advantage_creative" | "meta_advantage_audience" | "tiktok_smart_creative" | "tiktok_smart_targeting";

/** The switches in the order shown, with their names. */
export const AD_SWITCHES: { key: AdSwitch; label: string; help: string }[] = [
  { key: "meta_advantage_creative", label: "Meta Advantage+ creative", help: "Meta may adjust my pictures and texts to suit each person, such as brightness, crops and short text variants." },
  { key: "meta_advantage_audience", label: "Meta Advantage+ audience", help: "Meta may show my ads beyond the audience I set when it expects better results." },
  { key: "tiktok_smart_creative", label: "TikTok Smart Creative", help: "TikTok may mix my videos, texts and music into new versions of the ad." },
  { key: "tiktok_smart_targeting", label: "TikTok smart targeting", help: "TikTok may widen who sees my ads beyond the audience I set." },
];

export const AD_PREFERENCE_DEFAULTS: AdPreferences = {
  google_images_share: "approve",
  google_recommendations: "auto",
  meta_advantage_creative: true,
  meta_advantage_audience: true,
  tiktok_smart_creative: true,
  tiktok_smart_targeting: true,
  google_first: false,
  google_first_all_pictures: true,
};

/** GET /api/v1/library/usage: the business's files against its plan. */
export interface LibraryUsage {
  files: Usage;
  megabytes: Usage;
  uploads_today: Usage;
  plan?: string;
  upgrade_hint?: string;
}

/** Fills a partial or missing answer so the screen never reads an undefined field. */
const withDefaults = (p: Partial<AdPreferences> | undefined): AdPreferences => ({ ...AD_PREFERENCE_DEFAULTS, ...(p ?? {}), locked: p?.locked ?? [] });

/** Null when the API does not offer this yet (404). */
const orNull = (e: { response?: { status?: number } }) => {
  if (e?.response?.status === 404) return null;
  throw e;
};

export const adAutomationApi = {
  preferences: () =>
    apiClient
      .get<AdPreferences>("/api/v1/ads-setup/preferences")
      .then((r) => withDefaults(r.data))
      .catch(orNull),
  save: (p: Partial<Omit<AdPreferences, "locked">>) => apiClient.put<AdPreferences>("/api/v1/ads-setup/preferences", p).then((r) => withDefaults(r.data)),
  usage: () =>
    apiClient
      .get<LibraryUsage>("/api/v1/library/usage")
      .then((r) => r.data)
      .catch(orNull),
};
