import { apiClient } from "./client";
import type { LockedFeature } from "./plan-limits";

/**
 * The assets of a Performance Max campaign per asset group (MarketFlow plan M2): ours and the
 * ones Google made, against Google's limits, plus search themes and audience signals.
 * GET /api/v1/ads-setup/google/assets.
 */
export type AssetFieldType =
  | "YOUTUBE_VIDEO"
  | "MARKETING_IMAGE"
  | "SQUARE_MARKETING_IMAGE"
  | "PORTRAIT_MARKETING_IMAGE"
  | "LOGO"
  | "LANDSCAPE_LOGO"
  | "HEADLINE"
  | "LONG_HEADLINE"
  | "DESCRIPTION";

export interface AssetCount {
  ours: number;
  google: number;
  limit: number;
}

export interface GoogleAsset {
  id: string;
  field_type: string;
  source: "ours" | "google" | string;
  type: "IMAGE" | "YOUTUBE_VIDEO" | "TEXT" | string;
  text?: string;
  image_url?: string;
  youtube_id?: string;
  /** Google's serving status in the group (ELIGIBLE, LIMITED, NOT_ELIGIBLE, ...). */
  primary_status?: string;
  status?: string;
  /** Set when Google's review limits or refuses it: APPROVED_LIMITED, AREA_OF_INTEREST_ONLY, DISAPPROVED. */
  approval?: string;
  /** The policies Google names for that, in its own words ("HEALTH_IN_PERSONALIZED_ADS"). */
  policy_topics?: string[];
}

export interface SearchTheme {
  text: string;
  approval_status?: string;
  disapproval_reasons?: string[];
}

/** One kind of asset that keeps a group from Google's "Excellent". */
export interface AssetNeed {
  field: string;
  have: number;
  want: number;
}

/** A sitelink, callout or lead form on the campaign or on the whole account. */
export interface CampaignExtra {
  kind: "sitelink" | "callout" | "lead_form";
  text: string;
  url?: string;
  source: "ours" | "google" | string;
  account?: boolean;
}

export interface AssetGroup {
  id: string;
  name: string;
  /** PENDING while Google rates the group again after a change. */
  ad_strength?: string;
  status?: "ENABLED" | "PAUSED" | string;
  /** Google's review of the whole group, when it holds it back: APPROVED_LIMITED or DISAPPROVED. */
  approval?: string;
  missing?: AssetNeed[];
  counts?: Partial<Record<string, AssetCount>>;
  assets?: GoogleAsset[];
  search_themes?: { count: number; limit: number; items?: SearchTheme[] };
  audience_signals?: number;
}

export interface GoogleAssets {
  campaign_id: string;
  groups: AssetGroup[];
  automation?: { type: string; status: string }[];
  /** When this was read from Google. */
  read_at?: string;
  /** Absent when Google did not answer for them. */
  extras?: CampaignExtra[];
  want_sitelinks?: number;
  /** What Google made on the account, in use or not; absent when unread. */
  google_made?: GoogleAsset[];
  video_note?: string;
  /** The campaign's asset groups in Google Ads, and Google's policy manager, for this account. */
  groups_link?: string;
  policy_link?: string;
  share_mode?: "approve" | "auto";
  locked?: LockedFeature[];
}

export const googleAssetsApi = {
  /** Null when the API does not offer the list yet (404). */
  get: (accountId: string, campaignId: string) =>
    apiClient
      .get<GoogleAssets>("/api/v1/ads-setup/google/assets", { params: { account_id: accountId, campaign_id: campaignId } })
      .then((r) => ({ ...r.data, groups: r.data?.groups ?? [] }) as GoogleAssets)
      .catch((e: { response?: { status?: number } }) => {
        if (e?.response?.status === 404) return null;
        throw e;
      }),
};

/** Field types in the order the owner reads them, with plain names. */
export const FIELD_LABEL: Record<AssetFieldType, string> = {
  YOUTUBE_VIDEO: "Videos",
  MARKETING_IMAGE: "Landscape images",
  SQUARE_MARKETING_IMAGE: "Square images",
  PORTRAIT_MARKETING_IMAGE: "Portrait images",
  LOGO: "Logos",
  LANDSCAPE_LOGO: "Landscape logos",
  HEADLINE: "Headlines",
  LONG_HEADLINE: "Long headlines",
  DESCRIPTION: "Descriptions",
};

const ORDER = Object.keys(FIELD_LABEL) as AssetFieldType[];

export interface CountRow {
  field: string;
  label: string;
  ours: number;
  google: number;
  total: number;
  limit: number;
  /** "5 of 15", or "5" when Google gave no limit. */
  text: string;
  full: boolean;
}

/** Turns the per-field counts into table rows, known fields first in reading order. */
export function countRows(counts: AssetGroup["counts"]): CountRow[] {
  if (!counts) return [];
  const fields = Object.keys(counts).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return fields.map((field) => {
    const c = counts[field] ?? { ours: 0, google: 0, limit: 0 };
    const ours = c.ours ?? 0;
    const google = c.google ?? 0;
    const limit = c.limit ?? 0;
    const total = ours + google;
    return {
      field,
      label: FIELD_LABEL[field as AssetFieldType] ?? humanField(field),
      ours,
      google,
      total,
      limit,
      text: limit > 0 ? `${total} of ${limit}` : String(total),
      full: limit > 0 && total >= limit,
    };
  });
}

const NEED_WORDS: Record<string, [one: string, many: string]> = {
  YOUTUBE_VIDEO: ["video of your own", "videos of your own, 10 seconds or more, one each in wide, square and tall"],
  MARKETING_IMAGE: ["wide picture", "wide pictures"],
  SQUARE_MARKETING_IMAGE: ["square picture", "square pictures"],
  PORTRAIT_MARKETING_IMAGE: ["tall picture", "tall pictures"],
  LOGO: ["square logo", "square logos"],
  LANDSCAPE_LOGO: ["wide logo", "wide logos"],
  HEADLINE: ["headline", "headlines"],
  LONG_HEADLINE: ["long headline", "long headlines"],
  DESCRIPTION: ["description", "descriptions"],
};

/** "2 more tall pictures": what a group still needs, as the owner reads it. */
export function needText(n: AssetNeed): string {
  const more = n.want - n.have;
  const [one, many] = NEED_WORDS[n.field] ?? [humanField(n.field).toLowerCase(), humanField(n.field).toLowerCase()];
  return `${more}${n.have > 0 ? " more" : ""} ${more === 1 ? one : many}`;
}

/** What Google made by itself, counted by kind: "2 videos, 1 picture". */
export function madeText(made: Pick<GoogleAsset, "type">[]): string {
  const count = (type: string) => made.filter((a) => a.type === type).length;
  const word = (n: number, one: string, many: string) => (n === 0 ? null : `${n} ${n === 1 ? one : many}`);
  const known = [word(count("YOUTUBE_VIDEO"), "video", "videos"), word(count("IMAGE"), "picture", "pictures"), word(count("TEXT"), "text", "texts")];
  const other = made.filter((a) => !["YOUTUBE_VIDEO", "IMAGE", "TEXT"].includes(a.type)).length;
  return [...known, word(other, "other asset", "other assets")].filter(Boolean).join(", ");
}

const rank = (f: string) => {
  const i = ORDER.indexOf(f as AssetFieldType);
  return i < 0 ? ORDER.length : i;
};

/** "CALL_TO_ACTION_SELECTION" becomes "Call to action selection". */
export function humanField(f: string): string {
  const s = f.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Google's serving status of an asset in its group, in plain words, with a badge tone. Google
 * dropped the asset performance label from the API, so the panel shows this instead.
 */
export const PRIMARY_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  ELIGIBLE: { label: "Showing", tone: "success" },
  LIMITED: { label: "Limited", tone: "warning" },
  NOT_ELIGIBLE: { label: "Not showing", tone: "danger" },
  PENDING: { label: "In review", tone: "neutral" },
  PAUSED: { label: "Paused", tone: "neutral" },
  REMOVED: { label: "Removed", tone: "neutral" },
};

/** The items Google's review holds back, together under the reason it gives. Refused ones first. */
export function heldBack(assets: GoogleAsset[] = []): { refused: boolean; reason: string; items: GoogleAsset[] }[] {
  const by = new Map<string, { refused: boolean; reason: string; items: GoogleAsset[] }>();
  for (const a of assets) {
    if (!a.approval) continue;
    const refused = a.approval === "DISAPPROVED";
    const reason = (a.policy_topics ?? []).map(humanField).join(", ");
    const key = `${refused}|${reason}`;
    const held = by.get(key) ?? { refused, reason, items: [] };
    held.items.push(a);
    by.set(key, held);
  }
  return [...by.values()].sort((a, b) => Number(b.refused) - Number(a.refused));
}

/** A theme's review status in plain words. */
export const THEME_STATUS: Record<string, string> = {
  APPROVED: "Approved",
  DISAPPROVED: "Not approved",
  UNDER_REVIEW: "In review",
};

/** The public link for a YouTube video id. */
export const youtubeLink = (id: string) => `https://youtu.be/${encodeURIComponent(id)}`;
