import { apiClient } from "./client";

/**
 * Pictures for posters and videos, gathered for the owner (marketflow-api
 * creative/asset_candidates.go; owner 2026-12-03: no owner ever pastes photo links). The order is
 * the offering's photos, its own web page, the business's website, its own recent Facebook and
 * Instagram pictures, then the stored brand pictures.
 */

export type AssetSource =
  | "offering"
  | "official"
  | "flp_pool"
  | "brand_pool"
  | "shared_pool"
  | "offering_page"
  | "website"
  | "social"
  | "brand"
  | "ai"
  | "stock"
  | "upload";

/** A candidate is a picture unless kind says "clip" (a video clip, sent as a video ad's footage). */
export type AssetKind = "clip";

/**
 * Who took a free stock photo and under which licence (marketflow-api creative/asset_stock.go).
 * Unsplash asks that the photographer and Unsplash are named on the photo, with these links.
 */
export interface StockCredit {
  photographer?: string;
  photographer_url?: string;
  provider: "pexels" | "unsplash";
  page_url?: string;
  licence: string;
  licence_url: string;
}

/** Which ad the pictures are for: it decides how many pictures it needs. */
export type AssetNeedKind = "poster" | "video";

/** The brief's latest "Make pictures with AI" job (marketflow-api creative/asset_ai.go). */
export interface AIPictureJob {
  job_id: string;
  status: "running" | "done" | "failed";
  asked: number;
  made: number;
  started_at: string;
  finished_at?: string;
  /** A plain sentence for the owner when not every picture was made. */
  note?: string;
  /** The brand pictures this job made; they are ticked when it finishes. */
  image_ids?: string[];
  credits?: number;
  /** Free stock photos the job found before making any with AI, and their ids. */
  stock?: number;
  stock_ids?: string[];
}

export interface AssetCandidate {
  url: string;
  source: AssetSource;
  /** Where it was found, in plain words ("Products page, hero"). */
  from?: string;
  /** Set for a stored brand picture; its url is a link that expires in minutes. */
  brand_image_id?: string;
  preselected: boolean;
  /** True when the picture matches the ad's offering (its description, file or page); these come first. */
  fits?: boolean;
  /** Set for a free stock photo: its id and the credit its tile shows. */
  stock_id?: string;
  credit?: StockCredit;
  /** "clip" for a video clip; absent for a picture. */
  kind?: AssetKind;
  /** A clip's length in seconds, when known. */
  duration_s?: number;
}

/** True for a video clip candidate. */
export function isClip(c: Pick<AssetCandidate, "kind">): boolean {
  return c.kind === "clip";
}

/** A clip's length as m:ss ("0:14"), or "" when unknown. */
export function clipLength(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The candidates a form shows: clips only when it takes clips (a video ad), never on a poster. */
export function shownCandidates(list: AssetCandidates | undefined, maxClips: number): AssetCandidate[] {
  return (list?.candidates ?? []).filter((c) => maxClips > 0 || !isClip(c));
}

export interface AssetCandidates {
  candidates: AssetCandidate[];
  max: number;
  preselect: number;
  limits: { video_photos: number; video_clips: number; poster_photos: number };
  notes?: string[];
  can_find_more: boolean;
  not_gathered: string[];
  /** After "Find more pictures": how many new pictures were kept. */
  found?: number;
  /** True when "Make pictures with AI" can run. */
  can_make_with_ai?: boolean;
  /** True when free stock photos are searched first (they need no plan feature or credits). */
  can_find_stock?: boolean;
  /** How many pictures each kind of ad still needs (its limit minus the pictures that fit). */
  ai_need?: Partial<Record<AssetNeedKind, number>>;
  ai_job?: AIPictureJob;
  /** Ready styles from the business's resource pools a video ad may follow (free of the remix count). */
  remixes?: PoolRemix[];
  /** The platform's shared resources (a phone with M-Pesa open), offered when changing one scene. */
  shared?: AssetCandidate[];
}

/** A ready style from a resource pool (marketflow-api creative/resource_pool.go). */
export interface PoolRemix {
  id: string;
  pool: string;
  name: string;
  label: string;
  remix: Record<string, unknown>;
  /** True when it was made for the ad's own product; the first such one is preselected. */
  fits: boolean;
  preselected: boolean;
  caution?: string;
}

/** The pool style ticked at first: the server's preselected one, else none. */
export function initialPoolRemix(list: AssetCandidates | undefined): string {
  return list?.remixes?.find((r) => r.preselected)?.id ?? "";
}

const base = "/api/v1/creative/briefs";

/** Reading websites can take a while; the server answers within about 15 s, so allow more. */
const FIND_MORE_TIMEOUT_MS = 60_000;

/** Starting a picture job answers at once; the pictures arrive in later reads of the list. */
const GENERATE_TIMEOUT_MS = 30_000;

/** How often, and how many times at most, the list is read while pictures are being made. */
export const AI_POLL_MS = 6_000;
export const AI_POLL_MAX = 30;

function clean(r: AssetCandidates): AssetCandidates {
  return { ...r, candidates: r.candidates ?? [], notes: r.notes ?? [], not_gathered: r.not_gathered ?? [] };
}

export const assetCandidatesApi = {
  list: (briefId: string) => apiClient.get<AssetCandidates>(`${base}/${briefId}/assets`).then((r) => clean(r.data)),
  /** Reads the offering's page and the website once, keeps new pictures and answers the refreshed list. */
  findMore: (briefId: string) =>
    apiClient
      .post<AssetCandidates>(`${base}/${briefId}/assets/find`, undefined, { timeout: FIND_MORE_TIMEOUT_MS })
      .then((r) => clean(r.data)),
  /**
   * Starts making the pictures the ad still needs with AI. count is only a cap: the server counts
   * the need again. Paid AI work: 402 when credits are used up, 403 when the plan does not include it.
   */
  generate: (briefId: string, body: { for: AssetNeedKind; count: number; prompt?: string }) =>
    apiClient
      .post<AssetCandidates>(`${base}/${briefId}/assets/generate`, body, { timeout: GENERATE_TIMEOUT_MS })
      .then((r) => clean(r.data)),
};

/** Labels for where a picture came from, shown on its tile. */
export const SOURCE_LABELS: Record<AssetSource, string> = {
  offering: "Product photo",
  official: "Official Forever photo",
  flp_pool: "Forever resource",
  brand_pool: "Your brand resource",
  shared_pool: "Shared resource",
  offering_page: "Product page",
  website: "Your website",
  social: "Your social pages",
  brand: "Your pictures",
  ai: "Made with AI",
  stock: "Stock photo",
  upload: "Your clip",
};

/** Sources whose tile always says where the picture came from, even when it fits. */
const LABELLED = new Set<AssetSource>(["ai", "stock", "official", "flp_pool", "brand_pool", "shared_pool", "social", "upload"]);

/**
 * The words on a picture's tile. A picture from the business's own Facebook or Instagram says which
 * ("Your Facebook", sent by the server as from); a fitting website or brand picture says it fits.
 */
export function tileLabel(c: Pick<AssetCandidate, "source" | "from" | "fits">): string {
  if (c.source === "social") return c.from || SOURCE_LABELS.social;
  if (LABELLED.has(c.source)) return SOURCE_LABELS[c.source];
  return c.fits ? "Fits this ad" : SOURCE_LABELS[c.source];
}

const PROVIDER_NAMES: Record<StockCredit["provider"], string> = { pexels: "Pexels", unsplash: "Unsplash" };

/** The plain name of a stock photo library ("Pexels"). */
export function providerName(p: StockCredit["provider"]): string {
  return PROVIDER_NAMES[p] ?? p;
}

/**
 * How many pictures to ask AI for: the ad's limit minus the ticked pictures that fit, never more
 * than the server says the ad still needs.
 */
export function aiPicturesNeeded(list: AssetCandidates | undefined, kind: AssetNeedKind, selected: string[], max: number): number {
  if (!list) return 0;
  const chosen = new Set(selected);
  const tickedFits = list.candidates.filter((c) => c.fits && !isClip(c) && chosen.has(candidateId(c))).length;
  const mine = Math.max(max - tickedFits, 0);
  const server = list.ai_need?.[kind];
  return typeof server === "number" ? Math.min(mine, server) : mine;
}

/**
 * A candidate's identity in the picker. A brand picture's link changes each time the list is
 * read (it expires), so it is known by its id; any other picture by its address.
 */
export function candidateId(c: AssetCandidate): string {
  return c.brand_image_id ? `brand:${c.brand_image_id}` : c.url;
}

/**
 * The ticks within the limits: at most max pictures and maxClips clips, in order. Ids no longer
 * offered are kept only while the list is unknown.
 */
export function withinLimits(list: AssetCandidates | undefined, ids: string[], max: number, maxClips = 0): string[] {
  if (!list) return ids.slice(0, max + maxClips);
  const byId = new Map(list.candidates.map((c) => [candidateId(c), c] as const));
  let photos = 0;
  let clips = 0;
  const out: string[] = [];
  for (const id of ids) {
    const c = byId.get(id);
    if (!c || out.includes(id)) continue;
    if (isClip(c)) {
      if (clips < maxClips) {
        clips++;
        out.push(id);
      }
    } else if (photos < max) {
      photos++;
      out.push(id);
    }
  }
  return out;
}

/** The pictures (and, for a video ad, clips) ticked when the picker opens: the server's preselected ones. */
export function initialSelection(list: AssetCandidates | undefined, max: number, maxClips = 0): string[] {
  const ids = (list?.candidates ?? []).filter((c) => c.preselected).map(candidateId);
  return list ? withinLimits(list, ids, max, maxClips) : ids.slice(0, max);
}

/** Links typed one per line (or separated by spaces), kept only when they are http(s). */
export function linksFrom(text: string, max: number): string[] {
  return text
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//.test(s))
    .slice(0, max);
}

/**
 * The photo_urls a form sends: the ticked pictures in the picker's order, then links added by
 * hand, without repeats, at most max. Brand pictures go as their current link; the server keeps
 * them by key.
 */
export function selectedPhotoUrls(list: AssetCandidates | undefined, selected: string[], linkText: string, max: number): string[] {
  const chosen = new Set(selected);
  const out: string[] = [];
  for (const c of list?.candidates ?? []) {
    if (!isClip(c) && chosen.has(candidateId(c)) && !out.includes(c.url)) out.push(c.url);
  }
  for (const u of linksFrom(linkText, max)) {
    if (!out.includes(u)) out.push(u);
  }
  return out.slice(0, max);
}

/**
 * The footage_urls a video ad sends: the ticked clips in the picker's order, then clip links added
 * by hand, without repeats, at most maxClips.
 */
export function selectedClipUrls(list: AssetCandidates | undefined, selected: string[], clipLinkText: string, maxClips: number): string[] {
  const chosen = new Set(selected);
  const out: string[] = [];
  for (const c of list?.candidates ?? []) {
    if (isClip(c) && chosen.has(candidateId(c)) && !out.includes(c.url)) out.push(c.url);
  }
  for (const u of linksFrom(clipLinkText, maxClips)) {
    if (!out.includes(u)) out.push(u);
  }
  return out.slice(0, maxClips);
}

/** How many ticked ids are clips. */
export function tickedClips(list: AssetCandidates | undefined, selected: string[]): number {
  const clips = new Set((list?.candidates ?? []).filter(isClip).map(candidateId));
  return selected.filter((id) => clips.has(id)).length;
}

/**
 * Ticks or unticks one candidate, never past its limit: max for pictures, maxClips for clips.
 * Without the list (or for a picture) only the picture limit counts.
 */
export function toggleSelection(selected: string[], id: string, max: number, list?: AssetCandidates, maxClips = 0): string[] {
  if (selected.includes(id)) return selected.filter((x) => x !== id);
  const c = list?.candidates.find((x) => candidateId(x) === id);
  if (c && isClip(c)) return tickedClips(list, selected) < maxClips ? [...selected, id] : selected;
  const photos = selected.length - tickedClips(list, selected);
  return photos < max ? [...selected, id] : selected;
}
