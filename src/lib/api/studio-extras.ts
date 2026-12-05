import { apiClient } from "./client";
import type { BriefInput, CreativeBrief } from "./creative";

/**
 * Studio additions (owner, 2026-11-30): several audiences on one ad, the Teaser series ad type
 * and YouTube playlists in the post dialog (marketflow-api creative/teaser_series.go,
 * publishing/youtube_playlists.go).
 */

/** A brief with several audiences; the API joins them into `audience` for the writers. */
export type BriefWithAudiences = BriefInput & { audiences?: string[] };

export const MAX_AUDIENCES = 5;

export interface TeaserSeriesInput {
  title: string;
  offering: Record<string, unknown>;
  audiences?: string[];
  language?: "en" | "sw" | "mix";
  /** 3 to 5 ads: the clues and the reveal. */
  parts: number;
  /** The first ad's post time (ISO); each next one follows interval_days later. */
  start_at?: string;
  interval_days: number;
  launch?: string;
  tagline?: string;
  cta?: string;
  waitlist_url?: string;
  teaser?: string;
  /** One line per ad, the last one being the reveal; empty lines take the default ladder. */
  clues?: string[];
}

/** A story series' genres (marketflow-api creative.StoryBible.Genre). */
export const STORY_GENRES = ["drama", "comedy", "romance", "mystery", "inspiring"] as const;
export type StoryGenre = (typeof STORY_GENRES)[number];

/** One recurring character of a story series. */
export interface StoryCast {
  name: string;
  role: string;
  look?: string;
  voice?: "female" | "male";
}

/** What every episode of a story series shares. */
export interface StoryBible {
  premise: string;
  genre?: string;
  cast: StoryCast[];
}

/** A story series (marketflow-api POST /creative/story-series, creative/story_series.go). */
export interface StorySeriesInput {
  title: string;
  offering: Record<string, unknown>;
  audiences?: string[];
  language?: "en" | "sw" | "mix";
  /** 3 to 8 episodes, the last one the finale. */
  episodes: number;
  start_at?: string;
  interval_days: number;
  bible: StoryBible;
  /** One line per episode; an empty one is left to the writer. */
  beats?: string[];
  cta?: string;
}

/** One ad of a series on the series board (marketflow-api creative/series_board.go). */
export interface SeriesBoardPart {
  brief_id: string;
  title: string;
  index: number;
  total: number;
  stage: string;
  line?: string;
  publish_at?: string;
  status: "planned" | "making" | "failed" | "to_review" | "approved" | "scheduled" | "posted" | "archived";
  posted_at?: string;
  current: boolean;
}

/** A teaser or story series in order, with a story series' bible. */
export interface SeriesBoard {
  id: string;
  kind: "teaser" | "story";
  total: number;
  cta?: string;
  story?: StoryBible;
  parts: SeriesBoardPart[];
}

/** A refused story series over the plan's monthly episodes (402 usage_limit_exceeded). */
export interface StoryLimit {
  message: string;
  limit?: number;
  used?: number;
  upgradePath: string;
}

/** Reads a 402 usage_limit_exceeded for story episodes, null for any other error. */
export function storyLimitOf(err: unknown): StoryLimit | null {
  const r = (err as { response?: { status?: number; data?: Record<string, unknown> } })?.response;
  const d = r?.data;
  if (r?.status !== 402 || d?.code !== "usage_limit_exceeded") return null;
  return {
    message: typeof d.error === "string" ? d.error : "Your plan's story episodes for this month are used.",
    limit: typeof d.limit === "number" ? d.limit : undefined,
    used: typeof d.used === "number" ? d.used : undefined,
    upgradePath: typeof d.upgrade_path === "string" ? d.upgrade_path : "/settings/billing",
  };
}

/** The default curiosity ladder, mirrored from the API so the form can show it. */
export function defaultClues(parts: number): string[] {
  const cover = "The thing is covered (a cloth, a box, a shadow) with a question mark; nothing about it is shown or said";
  const detail = "The cover lifts a little: one close detail (a texture, a weave, a colour) in warm golden light, still no name";
  const who = "A hint of who it is for: hands, a place or a moment of the people it serves, the thing still out of sight";
  const moment = "The feeling it is for: a celebration hint (confetti, a toast, a hug), the thing still unnamed";
  const reveal = "The reveal: it opens and is shown, named, with the line under the name, the launch date and the one next step";
  if (parts === 3) return [cover, moment, reveal];
  if (parts === 5) return [cover, detail, who, moment, reveal];
  return [cover, detail, moment, reveal];
}

/** What an uploaded video is for; it is a video version either way. A scene or remix upload is a short clip. */
export type UploadUse = "post" | "scene" | "testimonial" | "remix";

export interface UploadVideoInput {
  title: string;
  filename: string;
  content_type: string;
  size: number;
  width: number;
  height: number;
  use: UploadUse;
  /** The length the browser read; a short clip (scene, remix) must send it. */
  duration_ms?: number;
}

/** One upload from a device, as recycling sees it (marketflow-api creative/input_recycle.go). */
export interface InputItem {
  kind: "picture" | "clip";
  id: string;
  name?: string;
  bytes: number;
  used_at?: string;
  keep: boolean;
  /** Still needed by an ad being made or waiting for review: never deleted then. */
  in_use: boolean;
}

/** The space device uploads take, when used ones are deleted, and the short clip limits. */
export interface InputSpace {
  used_mb: number;
  /** -1: the plan has no space limit. */
  limit_mb: number;
  recycle_at_mb: number;
  threshold_pct: number;
  recycles: boolean;
  rule: string;
  items: InputItem[];
  clip: { max_seconds: number; max_mb: number };
}

/** Where to send the file: one PUT (url), or multipart parts of part_size bytes. */
export interface UploadTicket {
  version_id: string;
  brief_id: string;
  url?: string;
  /** Headers the single PUT must carry exactly (part of its signature). */
  headers?: Record<string, string>;
  upload_id?: string;
  part_urls?: string[];
  part_size?: number;
}

/** A finished upload: its compressed video, ready to use. */
export interface UploadedVideo {
  version_id: string;
  brief_id: string;
  title: string;
  use: UploadUse;
  url: string;
  width: number;
  height: number;
  duration_ms: number;
  bytes: number;
  created_at: string;
}

/** The largest video that can be uploaded (httpware video-sources) and the longest one used. */
export const UPLOAD_MAX_BYTES = 1024 * 1024 * 1024;
export const UPLOAD_MAX_SECONDS = 180;
/** The largest premade poster picture that can be uploaded (httpware images type, 5 MB). */
export const POSTER_MAX_BYTES = 5 * 1024 * 1024;

export interface YouTubePlaylist {
  id: string;
  title: string;
  privacy?: string;
  items: number;
}

/** What a YouTube post adds the video to. */
export interface YouTubePostOptions {
  playlist_ids?: string[];
  new_playlist?: string;
}

/** The post plan's extras (hashtags, the playlist name to offer, a teaser part's planned time). */
export interface PostPlanExtras {
  hashtags?: string[];
  playlist_name?: string;
  series_at?: string;
  series_label?: string;
}

export const studioExtrasApi = {
  createBrief: (data: BriefWithAudiences) => apiClient.post<CreativeBrief>("/api/v1/creative/briefs", data).then((r) => r.data),
  /** Starts uploading the owner's own video: where to send the file (marketflow-api upload.go). */
  startUpload: (data: UploadVideoInput) => apiClient.post<UploadTicket>("/api/v1/creative/uploads", data).then((r) => r.data),
  /** Private previews: while on, no review link can be shared and older links stop opening. */
  previewSettings: () => apiClient.get<{ private_previews: boolean }>("/api/v1/creative/preview-settings").then((r) => r.data),
  setPrivatePreviews: (on: boolean) =>
    apiClient.put<{ private_previews: boolean }>("/api/v1/creative/preview-settings", { private_previews: on }).then((r) => r.data),
  /** The business's finished (compressed) uploads, newest first; use filters by purpose. */
  listUploads: (use?: UploadUse) =>
    apiClient.get<{ uploads: UploadedVideo[] }>("/api/v1/creative/uploads", { params: use ? { use } : {} }).then((r) => r.data.uploads ?? []),
  /** The space device uploads take, the recycle rule and each upload's Keep mark. */
  inputSpace: () => apiClient.get<InputSpace>("/api/v1/creative/inputs").then((r) => r.data),
  /** Keeps an upload whatever the space, or lets it be deleted once used. */
  keepInput: (kind: InputItem["kind"], id: string, keep: boolean) =>
    apiClient.put(`/api/v1/creative/inputs/${kind}/${encodeURIComponent(id)}/keep`, { keep }).then(() => undefined),
  /** The file is sent: marketflow-api checks it and queues its compression. */
  completeUpload: (versionId: string, parts: { number: number; etag: string }[]) =>
    apiClient.post(`/api/v1/creative/uploads/${encodeURIComponent(versionId)}/complete`, { parts }).then((r) => r.data),
  createTeaserSeries: (data: TeaserSeriesInput) =>
    apiClient.post<{ briefs: CreativeBrief[] }>("/api/v1/creative/teaser-series", data).then((r) => r.data.briefs),
  createStorySeries: (data: StorySeriesInput) =>
    apiClient.post<{ briefs: CreativeBrief[] }>("/api/v1/creative/story-series", data).then((r) => r.data.briefs),
  /** The series an ad belongs to, in order with statuses (404 not_in_series for a single ad). */
  seriesBoard: (briefId: string) =>
    apiClient.get<SeriesBoard>(`/api/v1/creative/briefs/${encodeURIComponent(briefId)}/series`).then((r) => r.data),
  youtubePlaylists: (accountId: string, refresh = false) =>
    apiClient
      .get<{ playlists: YouTubePlaylist[] }>(`/api/v1/publishing/accounts/${accountId}/youtube-playlists`, { params: refresh ? { refresh: 1 } : undefined })
      .then((r) => r.data.playlists),
  setPageWebsite: (accountId: string) =>
    apiClient.post<{ website: string }>(`/api/v1/integrations/facebook-pages/${accountId}/website`).then((r) => r.data),
};
