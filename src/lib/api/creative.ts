import { aiClient, apiClient } from "./client";
import type { Paginated } from "./types";

/**
 * Creative Studio (marketflow-api modules/creative). A brief is one ad idea; each poster
 * made for it is a version. Versions are drafts until approved: their files expire after
 * 72 hours (7 days once extended), and an approved version's files are kept.
 */

export type Objective = "sales" | "leads" | "awareness" | "traffic";
export type PosterFormat = "1920x1080" | "1080x1080" | "1080x1350" | "1080x1920";
export type Tier = "standard" | "premium";
export type VersionStatus = "queued" | "rendering" | "ready" | "failed" | "approved" | "rejected" | "superseded" | "script_ready";

/** A sellable item from the business's own data (inventory, a POS promotion, or the platform's website). */
export interface Offering {
  source: string;
  source_id: string;
  /** GOODS | SERVICE | RECIPE | PROMOTION, or a website kind for the platform tenant. */
  type: string;
  name: string;
  sku?: string;
  description?: string;
  price?: number;
  photo_urls?: string[];
  promo_code?: string;
  ends_at?: string;
}

export interface CreativeAsset {
  id: string;
  /** image | video | thumbnail | scene (scene is the poster's background, not for people). */
  kind: string;
  url: string;
  bytes: number;
  width: number;
  height: number;
  duration_ms: number;
  expires_at?: string | null;
  created_at: string;
}

export interface CreativeVersion {
  id: string;
  brief_id: string;
  parent_version_id?: string | null;
  version_no: number;
  kind: "poster" | "video" | "video_ad";
  tier: Tier;
  format: PosterFormat;
  copy?: { prompt?: string; headline?: string; subline?: string; price?: string; cta?: string; layout?: string; points?: string[]; accent_word?: string; script?: unknown; end_card?: unknown };
  status: VersionStatus;
  credits: number;
  error?: string;
  approved_at?: string | null;
  metadata?: {
    restricted_categories?: string[];
    extended_at?: string;
    recompose?: boolean;
    /** A free branded card made from a team post's words (no picture). */
    text_card?: boolean;
    /** The poster words failed the marketing-laws review: the claim and the suggested honest lines. */
    copy_review?: { claim?: string; honest?: { headline?: string; subline?: string; cta?: string } };
    approval?: { at?: string; user_id?: string; channel?: string };
    /** The lines the team corrected after the compliance gate held the ad back. */
    correction?: { of?: string; changes?: { line: string; before: string; after: string }[] };
    [k: string]: unknown;
  };
  created_at: string;
  updated_at: string;
  edges?: { assets?: CreativeAsset[] };
}

export interface CreativeBrief {
  id: string;
  tenant_id: string;
  title: string;
  /** A snapshot of the offering when the brief was made; the owning service keeps the record. */
  offering?: Partial<Offering> & { name?: string };
  objective: Objective;
  audience?: string;
  language: "en" | "sw" | "mix";
  status: "active" | "archived";
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  edges?: { versions?: CreativeVersion[] };
}

export interface BriefInput {
  title?: string;
  offering?: Record<string, unknown>;
  objective?: Objective;
  audience?: string;
  language?: "en" | "sw" | "mix";
  status?: "active" | "archived";
  /** Kept on the brief; the Studio form sends `plan` (lib/studio/creative-plan.ts) and `request`, the owner's own words (lib/studio/brief-choices.ts). */
  metadata?: Record<string, unknown>;
}

export interface VersionInput {
  prompt: string;
  format: PosterFormat;
  tier: Tier;
  headline?: string;
  subline?: string;
  price?: string;
  cta?: string;
  photo_urls?: string[];
  parent_version_id?: string;
  /** How the words are laid out (event, list, benefits, teaser, hero; empty is the band), from the team's poster brief. */
  layout?: string;
  /** The event, list or benefit rows, at most 5. */
  points?: string[];
  /** One headline word drawn in the brand colour. */
  accent_word?: string;
}

export interface ReviseInput {
  headline?: string;
  subline?: string;
  price?: string;
  cta?: string;
}

export interface MotionInput {
  prompt?: string;
  /** 4 to 10, default 5. */
  seconds?: number;
  tier?: Tier;
}

/** What the "Make it move" box starts with (POST /creative/versions/{id}/motion-idea). */
export interface MotionIdea {
  prompt: string;
  seconds: number;
  /** The poster was uploaded with its own words, which stay as printed. */
  keeps_words: boolean;
}

/** GET /api/v1/os/creative/quote on marketflow-ai. balance -1 means unlimited or unknown. */
export interface CreativeQuote {
  /** The tier the poster is made and charged at (the platform's premium default included). */
  tier: Tier;
  format?: PosterFormat;
  count: number;
  credits_each: number;
  credits_needed: number;
  balance: number;
  enough: boolean;
  shortfall: number;
  suggested_bundle?: { code: string; units: number; price_kes: number };
}

export interface ReviewLink {
  path: string;
  token: string;
  expires_at: string;
}

const base = "/api/v1/creative";

/** The Studio list's filters (marketflow-api creative.BriefFilter): status all, active or archived. */
export interface BriefListQuery {
  status?: "all" | "active" | "archived";
  page?: number;
  limit?: number;
  q?: string;
  objective?: string;
  language?: string;
  source?: "" | "promotion" | "catalogue" | "typed";
  from?: string;
  to?: string;
}

export const creativeApi = {
  briefs: (params: BriefListQuery) =>
    apiClient
      .get<Paginated<CreativeBrief>>(`${base}/briefs`, {
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v !== undefined)),
      })
      .then((r) => ({ ...r.data, data: r.data.data ?? [] })),
  brief: (id: string) => apiClient.get<CreativeBrief>(`${base}/briefs/${id}`).then((r) => r.data),
  createBrief: (data: BriefInput) => apiClient.post<CreativeBrief>(`${base}/briefs`, data).then((r) => r.data),
  updateBrief: (id: string, data: BriefInput) => apiClient.put<CreativeBrief>(`${base}/briefs/${id}`, data).then((r) => r.data),
  /** Gives an ad made before lead pages existed its own published page. Safe to repeat. */
  makeLeadPage: (id: string) => apiClient.post<CreativeBrief>(`${base}/briefs/${id}/lead-page`).then((r) => r.data),
  /** 503 when the catalogue can't be reached; the picker then takes free text. */
  offerings: (q: string) => apiClient.get<{ data: Offering[] }>(`${base}/offerings`, { params: { q } }).then((r) => r.data.data ?? []),

  makePoster: (briefId: string, data: VersionInput) => apiClient.post<CreativeVersion>(`${base}/briefs/${briefId}/versions`, data).then((r) => r.data),
  /** A free branded card with the team post's words, for a post with no picture (owner, 2026-12-03). */
  makeTextCard: (briefId: string, words: { headline?: string; subline?: string; cta?: string } = {}) =>
    apiClient.post<CreativeVersion>(`${base}/briefs/${briefId}/text-card`, words).then((r) => r.data),
  version: (id: string) => apiClient.get<CreativeVersion>(`${base}/versions/${id}`).then((r) => r.data),
  approve: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/approve`).then((r) => r.data),
  discard: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/discard`).then((r) => r.data),
  /** Discard and delete forever (owner or admin): the version and its files go now; the ad's last version takes the ad. */
  discardForever: (id: string) =>
    apiClient
      .post<{ status: "deleted"; brief_deleted: boolean; brief_id: string }>(`${base}/versions/${id}/discard`, undefined, { params: { forever: "true" } })
      .then((r) => r.data),
  /** Deletes an archived ad for good with every version and file (admins). 409 while a campaign or post still uses it. */
  deleteBrief: (id: string) => apiClient.delete(`${base}/briefs/${id}`).then(() => undefined),
  /** Brings back a discarded version while its files are still stored (admins). */
  restoreVersion: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/restore`).then((r) => r.data),
  /** Tells the API an approved video was downloaded (starts its 48-hour removal countdown). */
  downloaded: (assetId: string) => apiClient.post(`${base}/assets/${assetId}/downloaded`).then(() => undefined),
  /** The file itself, served as an attachment by the API (the storage origin would open it in a tab). */
  file: (assetId: string) =>
    apiClient.get<Blob>(`${base}/assets/${assetId}/file`, { responseType: "blob" }).then((r) => ({
      blob: r.data,
      name: fileNameFrom(String(r.headers["content-disposition"] ?? "")),
    })),
  /** Makes a poster again with today's design rules; the old one and its files are deleted once the new one starts. 409 when it is posted or scheduled. */
  redraw: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/redraw`).then((r) => r.data),
  revise: (id: string, data: ReviseInput) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/revise`, data).then((r) => r.data),
  /** Has the team put a held-back ad's words right; route is what the compliance gate's refusal names. Reading them takes some seconds. */
  correct: (route: string) => apiClient.post<CreativeVersion>(`/api/v1${route}`, undefined, { timeout: 58_000 }).then((r) => r.data),
  extend: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/extend`).then((r) => r.data),
  /** The movement suggested for a poster, read from the poster itself; the first reading takes some seconds. */
  motionIdea: (id: string) => apiClient.post<MotionIdea>(`${base}/versions/${id}/motion-idea`, undefined, { timeout: 58_000 }).then((r) => r.data),
  motion: (id: string, data: MotionInput) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/motion`, data).then((r) => r.data),
  reviewLink: (id: string, hours: number) => apiClient.post<ReviewLink>(`${base}/versions/${id}/review-link`, { hours }).then((r) => r.data),
  revokeReviewLinks: (id: string) => apiClient.delete(`${base}/versions/${id}/review-link`).then(() => undefined),

  /** The brief's tenant is named so a platform owner working in a business sees that business's balance. */
  /** The tier and format are the poster's own, so the quote is priced the way the make charges. */
  quote: (tenantId: string, tier: Tier, count = 1, format?: PosterFormat) =>
    aiClient
      .get<CreativeQuote>("/api/v1/os/creative/quote", { params: { tier, count, format }, headers: { "X-Tenant-ID": tenantId } })
      .then((r) => r.data),
};

/** The file people look at: the clip for a motion poster, else the poster image. */
export function mainAsset(v: CreativeVersion): CreativeAsset | undefined {
  const assets = v.edges?.assets ?? [];
  return assets.find((a) => a.kind === (v.kind === "poster" ? "image" : "video")) ?? assets.find((a) => a.kind === "image");
}

/** A still to show before a video plays (the version's image, when it has one). */
export function posterFrame(v: CreativeVersion): string | undefined {
  if (v.kind === "poster") return undefined;
  return (v.edges?.assets ?? []).find((a) => a.kind === "image")?.url ?? undefined;
}

/** When the draft's files go, if they are not kept forever. */
export function expiresAt(v: CreativeVersion): string | undefined {
  return mainAsset(v)?.expires_at ?? undefined;
}

export const IN_PROGRESS: VersionStatus[] = ["queued", "rendering"];

export const STATUS_LABEL: Record<VersionStatus, string> = {
  queued: "In the queue",
  rendering: "Being made",
  ready: "Waiting for review",
  failed: "Failed",
  approved: "Approved",
  rejected: "Discarded",
  superseded: "Replaced",
  script_ready: "Script to review",
};

export const FORMATS: { value: PosterFormat; label: string; hint: string }[] = [
  { value: "1920x1080", label: "Landscape", hint: "Full screen on laptops, desktops, TVs and phones held sideways" },
  { value: "1080x1350", label: "Portrait", hint: "Feed posts" },
  { value: "1080x1080", label: "Square", hint: "Feed and WhatsApp" },
  { value: "1080x1920", label: "Story", hint: "Stories and Status" },
];

export const OBJECTIVES: { value: Objective; label: string }[] = [
  { value: "sales", label: "Sales" },
  { value: "leads", label: "Leads" },
  { value: "awareness", label: "Awareness" },
  { value: "traffic", label: "Website visits" },
];

/** The CSS aspect class of a format, so previews keep the ad's own shape. */
export function aspectClass(format?: string): string {
  switch (format) {
    case "1920x1080":
      return "aspect-video";
    case "1080x1080":
      return "aspect-square";
    case "1080x1350":
      return "aspect-4/5";
    default:
      return "aspect-9/16";
  }
}

/** The filename in a Content-Disposition header, or a safe default. */
export function fileNameFrom(disposition: string): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return m ? decodeURIComponent(m[1]) : "marketflow-file";
}
