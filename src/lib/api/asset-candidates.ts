import { apiClient } from "./client";

/**
 * Pictures for posters and videos, gathered for the owner (marketflow-api
 * creative/asset_candidates.go; owner 2026-12-03: no owner ever pastes photo links). The order is
 * the offering's photos, its own web page, the business's website, then the stored brand pictures.
 */

export type AssetSource = "offering" | "offering_page" | "website" | "brand";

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
}

const base = "/api/v1/creative/briefs";

function clean(r: AssetCandidates): AssetCandidates {
  return { ...r, candidates: r.candidates ?? [], notes: r.notes ?? [], not_gathered: r.not_gathered ?? [] };
}

export const assetCandidatesApi = {
  list: (briefId: string) => apiClient.get<AssetCandidates>(`${base}/${briefId}/assets`).then((r) => clean(r.data)),
  /** Reads the offering's page and the website once, keeps new pictures and answers the refreshed list. */
  findMore: (briefId: string) => apiClient.post<AssetCandidates>(`${base}/${briefId}/assets/find`).then((r) => clean(r.data)),
};

/** Labels for where a picture came from, shown on its tile. */
export const SOURCE_LABELS: Record<AssetSource, string> = {
  offering: "Product photo",
  offering_page: "Product page",
  website: "Your website",
  brand: "Your pictures",
};

/**
 * A candidate's identity in the picker. A brand picture's link changes each time the list is
 * read (it expires), so it is known by its id; any other picture by its address.
 */
export function candidateId(c: AssetCandidate): string {
  return c.brand_image_id ? `brand:${c.brand_image_id}` : c.url;
}

/** The pictures ticked when the picker opens: the server's preselected ones, at most max. */
export function initialSelection(list: AssetCandidates | undefined, max: number): string[] {
  return (list?.candidates ?? [])
    .filter((c) => c.preselected)
    .map(candidateId)
    .slice(0, max);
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
    if (chosen.has(candidateId(c)) && !out.includes(c.url)) out.push(c.url);
  }
  for (const u of linksFrom(linkText, max)) {
    if (!out.includes(u)) out.push(u);
  }
  return out.slice(0, max);
}

/** Ticks or unticks one picture, never past max. */
export function toggleSelection(selected: string[], id: string, max: number): string[] {
  if (selected.includes(id)) return selected.filter((x) => x !== id);
  return selected.length < max ? [...selected, id] : selected;
}
