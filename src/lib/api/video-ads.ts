import { aiClient, apiClient } from "./client";
import type { CreativeVersion, PosterFormat } from "./creative";
import type { RemixStyle } from "./marketing-os";

/**
 * Video ads in the studio (Sprint 15): a script first, then for a presenter ad the
 * storyboard, then the paid render, and a scene-by-scene revision that reuses every
 * unchanged scene. Contract: marketflow/docs/sprint-plans/sprint-15-creative-studio.md.
 */

const base = "/api/v1/creative";

/** A scene change rewrites the scene with a model and reads the render quote: allow it a minute. */
const SCENE_CHANGE_TIMEOUT_MS = 90_000;

/** The owner's change of one scene. */
export interface SceneChangeInput {
  /** What the scene should show instead, in the owner's words (up to 400 characters). */
  change?: string;
  /** A picture or clip from the picker the scene is made from. */
  asset_url?: string;
  asset_kind?: "clip";
  /** The visual the cost was shown for; sent back with confirm so what is made is what was seen. */
  visual?: string;
  confirm?: boolean;
}

/** What a scene change costs and, once confirmed, the version that changes. */
export interface SceneChangeResult {
  stage: "storyboard" | "video";
  scene_id: string;
  visual: string;
  credits: number;
  /** -1: unlimited or unknown. */
  balance: number;
  enough: boolean;
  /** The provider cost, sent to the platform only. */
  cost_usd?: number;
  version?: CreativeVersion;
  /** The change joins the video's pending new version with the earlier changes; they are made together. */
  joined?: boolean;
}

/** One scene change recorded on a version (metadata.scene_changes). */
export interface SceneChangeEntry {
  scene_id: string;
  change?: string;
  stage?: "storyboard" | "video";
  at?: string;
}

export type VideoKind = "template" | "presenter" | "presenter_premium";
export type Shot = "presenter" | "product_clip" | "product_scene" | "b_roll" | "owner_footage" | "end_card";
export type Delivery = "ad" | "ugc" | "kids" | "story" | "info";

/** Music only (no narrator; the captions carry the message) or music and voice (owner, 2026-12-05). */
export type AudioMode = "music" | "music_voice";

/** The two soundtrack choices; music only is the default. */
export const AUDIO_MODES: { value: AudioMode; label: string; hint: string }[] = [
  { value: "music", label: "Music only", hint: "Background music with the message on screen, like most ads you see. No voice-over is made or charged; a presenter still speaks." },
  { value: "music_voice", label: "Music and voice", hint: "A voice reads the script; the music dips under each line and lifts between them." },
];

/** Transition sounds: the whoosh under each cut, the chime as the end card comes in and the opening sting. */
export type TransitionSound = "auto" | "off";

/**
 * The Sound panel's switches on a script waiting for review (2026-12-24): transition sounds, and
 * foley, the sound made from what each moving scene shows. A field left out keeps its value; a
 * change keeps an approved generation plan.
 */
export interface SoundChoice {
  transition_sounds?: TransitionSound;
  foley?: TransitionSound;
}

/** The shared transition sounds the Sound panel plays; one the library has not made yet is missing. */
export interface SoundSamples {
  transition?: string;
  reveal?: string;
  intro?: string;
}

/** A version's sound switches as stored in its metadata ("off", or missing for auto). */
export function soundChoices(meta: Record<string, unknown> | undefined): { transitionSounds: TransitionSound; foley: TransitionSound } {
  return { transitionSounds: meta?.sound === "off" ? "off" : "auto", foley: meta?.foley === "off" ? "off" : "auto" };
}

/** The moods the generated music can take; empty is the writer's own mood for the script. */
export const MUSIC_MOODS = ["upbeat", "calm", "warm", "dramatic", "playful", "inspiring"] as const;
export type MusicMood = (typeof MUSIC_MOODS)[number];

export interface VideoAdInput {
  kind: VideoKind;
  /** The soundtrack: music only (default) or music and voice. */
  audio_mode?: AudioMode;
  /** "off" leaves out the transition sounds; omitted is auto. */
  sound?: TransitionSound;
  /** The generated music's mood; omitted lets the script's mood lead. */
  music_mood?: MusicMood;
  /** Omitted: the tenant's default video size, else the platform's (1920x1080). */
  format?: PosterFormat;
  seconds: number;
  language: "en" | "sw" | "mix";
  voice?: string;
  delivery?: Delivery;
  voice_gender?: "female" | "male";
  voice_accent?: string;
  actor_prompt?: string;
  /** A person who agreed to be the presenter's look (brand faces). */
  face_id?: string;
  photo_urls?: string[];
  footage_urls?: string[];
  cta?: string;
  /** Optional music bed (https). music_licensed must confirm the right to use it in ads. */
  music_url?: string;
  music_licensed?: boolean;
  /** The ad template the script follows (GET /creative/ad-templates); empty lets the writer choose. */
  approach?: string;
  /** Up to 4 tactic keys (GET /os/tactics). */
  tactics?: string[];
  /** The structure and style of a working ad to follow (POST /os/remix). */
  remix?: RemixStyle;
  /** Real scenes from the owner's photos and clips instead of showing them as they are; unset is on. */
  owner_scenes?: boolean;
  /** A ready style from the business's resource pool (the picker's remixes), used when remix is empty; free. */
  remix_from?: string;
}

/** Who reads a line in a two-voice casual (UGC) ad; empty is the ad's one voice. */
export type Speaker = "" | "male" | "female";

export interface ScriptScene {
  id: string;
  shot: Shot;
  asset?: number;
  visual?: string;
  voiceover: string;
  caption: string;
  duration_s?: number;
  speaker?: Speaker;
  /** Where the scene happens, from the setting brief (place, neighbourhood, vibe, people, props). */
  setting?: string;
  /** The sound under the scene ("notification ping", "cash register"); the writer's, editable. */
  sfx?: string;
  /** Where the scene starts in the voice track (the writer sets it; kept on edits). */
  start_s?: number;
  /** The camera move of a scene made from the owner's photo ("slow orbit"). */
  move?: string;
}

export interface VideoScript {
  format?: string;
  hooks?: string[];
  scenes: ScriptScene[];
  cta?: string;
  /** The music mood the writer chose (calm, build, tension, release). */
  mood?: string;
  /** The presenter the writer described. */
  actor?: string;
  /** The ad template the writer followed. */
  approach?: string;
}

/** One ad template from marketflow-ai's library (the list is data, never hard-coded here). */
export interface AdTemplate {
  key: string;
  name: string;
  when_to_use: string;
  /** The video kinds it suits: template, presenter, ugc. */
  kinds: string[];
  two_voice: boolean;
  /** Facts it needs before it can be used: real_reviews, founder_story. */
  requires?: string[];
}

export interface AdTemplateList {
  templates: AdTemplate[];
  defaults: Record<string, string>;
}

/** The template library's kind for a video: a casual (UGC) delivery, a presenter, or photos. */
export function templateKind(kind: VideoKind, delivery: Delivery): "ugc" | "presenter" | "template" {
  if (delivery === "ugc") return "ugc";
  return kind === "template" ? "template" : "presenter";
}

/** The templates that suit a video, in library order. */
export function templatesFor(list: AdTemplate[], kind: VideoKind, delivery: Delivery): AdTemplate[] {
  const k = templateKind(kind, delivery);
  return list.filter((t) => t.kinds.includes(k));
}

/** A script uses two voices when its spoken lines name both a male and a female speaker. */
export function isTwoVoice(scenes: ScriptScene[]): boolean {
  const who = new Set(scenes.filter((s) => s.voiceover.trim() !== "" && s.speaker).map((s) => s.speaker));
  return who.has("male") && who.has("female");
}

export interface EndCard {
  headline?: string;
  subline?: string;
  price?: string;
  cta?: string;
}

export type FrameSource = "actor" | "photo" | "generated" | "footage";

export interface StoryboardStill {
  scene_id: string;
  url?: string;
  source: FrameSource;
  /** For a photo frame: which photo, and whether it is the offering's own or a matched brand picture. */
  photo?: number;
  origin?: "offering" | "library";
  /** For a generated still: the exact prompt it was drawn from. */
  prompt?: string;
}

export interface Storyboard {
  actor?: { url: string; prompt: string; seed: number };
  stills: StoryboardStill[];
  made_at?: string;
  approved_at?: string;
}

/** One hook variant's score before render (marketflow-ai hook_score.go): each part 0 to 1. */
export interface HookScore {
  hook: string;
  stop: number;
  curiosity: number;
  clarity: number;
  honesty: number;
  score: number;
  /** "model" or "heuristic" (the fallback when the model was down). */
  source: string;
  /** The hook the first scene opens on. */
  chosen?: boolean;
}

export interface Finding {
  quote?: string;
  issue: string;
  severity?: string;
  fix?: string;
}

export interface ScenePlan {
  scene_id: string;
  shot: Shot;
  work: "presenter" | "clip" | "still" | "footage";
  cached: boolean;
  seconds: number;
  route?: string;
  cost_usd: number;
  /** The generation plan: the first frame and the exact prompts the route is sent. */
  frame?: FrameSource;
  frame_url?: string;
  photo?: number;
  origin?: "offering" | "library";
  prompt?: string;
  negative_prompt?: string;
  still_prompt?: string;
  /** The scene's own tier when it differs by scene (premium with a standard fallback). */
  tier?: "standard" | "premium";
}

export interface VideoAdQuote {
  credits_needed: number;
  balance: number;
  enough: boolean;
  shortfall?: number;
  suggested_bundle?: { code: string; units: number; price_kes: number };
  plan?: {
    kind: VideoKind;
    scenes?: ScenePlan[];
    cached_scenes?: number;
    cost_usd?: number;
    clip_usd?: number;
    enhanced?: boolean;
    /** Real scenes were asked for but none fit the per-video limit. */
    enhance_dropped?: boolean;
    /** Scenes kept as photos so the rest fit the per-video limit. */
    plain_scenes?: string[];
    /** The moving scenes' foley still to make, in USD. */
    foley_usd?: number;
  };
  /** The per-video provider-cost ceiling in force (platform setting), in USD. */
  max_video_usd?: number;
  /** Names the plan this quote shows; approving it lets the render start. */
  plan_fingerprint?: string;
  plan_approved?: boolean;
  /** The price with the photos and clips shown as they are, sent when the plan makes scenes from them. */
  plain_credits?: number;
  /**
   * Sent when the plan had to show scenes as pictures for this video's cost limit: the budget in USD
   * that keeps every scene as planned (up to the platform's maximum), and what the ad then costs.
   */
  raise_budget_usd?: number;
  full_quality_credits?: number;
  /** The part of the price that pays for the moving scenes' foley, charged after the render for what is made. */
  foley_credits?: number;
}

/** Where a scene's first frame comes from, in the owner's words. */
export function frameLabel(s: Pick<ScenePlan, "frame" | "origin" | "photo">): string {
  switch (s.frame) {
    case "actor":
      return "The presenter";
    case "footage":
      return "Your video";
    case "photo":
      return s.origin === "library" ? `Brand picture ${s.photo ?? ""}`.trim() : `Product photo ${s.photo ?? ""}`.trim();
    default:
      return "New picture made for the scene";
  }
}

export interface Voice {
  voice_id: string;
  name: string;
  accent?: string;
  gender?: string;
  in_collection?: boolean;
  /** The provider's own free sample of the voice. */
  preview_url?: string;
}

export interface DeliveryOption {
  key: Delivery;
  name: string;
}

/** The voices that fit the owner's gender and accent choices ("" is any). */
export function voicesFor(voices: Voice[], gender: string, accent: string): Voice[] {
  return voices.filter(
    (v) =>
      (!gender || !v.gender || v.gender.toLowerCase() === gender) &&
      (!accent || (v.accent ?? "").toLowerCase().includes(accent.toLowerCase())),
  );
}

/** The accents the voice list offers, in the order first seen, without repeats. */
export function accentsOf(voices: Voice[]): string[] {
  const seen = new Map<string, string>();
  for (const v of voices) {
    const a = (v.accent ?? "").trim();
    if (a && !seen.has(a.toLowerCase())) seen.set(a.toLowerCase(), a);
  }
  return [...seen.values()];
}

/** The deliveries marketflow-ai offers, else the built-in list. */
export function deliveryOptions(fromApi: DeliveryOption[] | undefined): { value: Delivery; label: string }[] {
  const known = new Set(DELIVERIES.map((d) => d.value));
  const api = (fromApi ?? []).filter((d) => known.has(d.key)).map((d) => ({ value: d.key, label: d.name || d.key }));
  return api.length > 0 ? api : DELIVERIES;
}

/**
 * A finished video's length in whole seconds: the player's measured length when it has loaded,
 * else the script's scene lengths added up, else 0 (unknown; the server checks the limit too).
 */
export function videoLengthSeconds(measured: number | undefined, script?: VideoScript): number {
  if (measured && Number.isFinite(measured) && measured > 0) return Math.ceil(measured);
  const total = (script?.scenes ?? []).reduce((sum, s) => sum + (s.duration_s && s.duration_s > 0 ? s.duration_s : 0), 0);
  return Math.ceil(total);
}

/** The parts of a video ad version the studio reads. */
export function videoParts(v: CreativeVersion) {
  const copy = (v.copy ?? {}) as { script?: VideoScript; end_card?: EndCard };
  const meta = (v.metadata ?? {}) as {
    stage?: string;
    video_kind?: VideoKind;
    storyboard?: Storyboard;
    storyboard_error?: string;
    findings?: Finding[];
    hook_scores?: HookScore[];
    scene_cache?: unknown[];
    photo_urls?: string[];
    delivery?: Delivery;
    /** The soundtrack; a version made before modes existed has a narrator. */
    audio_mode?: AudioMode;
    /** A two-voice ad's voices by speaker (male, female). */
    voices_used?: Partial<Record<"male" | "female", string>>;
    two_voice_note?: string;
  };
  return {
    script: copy.script,
    endCard: copy.end_card ?? {},
    kind: meta.video_kind ?? "template",
    stage: meta.stage ?? "script",
    storyboard: meta.storyboard,
    storyboardError: meta.storyboard_error,
    findings: meta.findings ?? [],
    hookScores: meta.hook_scores ?? [],
    photos: meta.photo_urls ?? [],
    delivery: meta.delivery ?? "ad",
    audioMode: meta.audio_mode ?? "music_voice",
    voicesUsed: meta.voices_used ?? {},
    twoVoiceNote: meta.two_voice_note ?? "",
  };
}

export const videoAdsApi = {
  create: (briefId: string, data: VideoAdInput) =>
    apiClient.post<CreativeVersion>(`${base}/briefs/${briefId}/video-ads`, data).then((r) => r.data),
  saveScript: (id: string, data: { script?: VideoScript; end_card?: EndCard; sound?: SoundChoice }) =>
    apiClient.put<CreativeVersion>(`${base}/versions/${id}/script`, data).then((r) => r.data),
  storyboard: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/storyboard`).then((r) => r.data),
  /** A new storyboard with a newly drawn presenter (optionally from a new description). */
  redrawActor: ({ id, actorPrompt, faceId }: { id: string; actorPrompt?: string; faceId?: string }) =>
    apiClient
      // face_id "" goes back to a presenter not modelled on anyone; leaving it out keeps the choice.
      .post<CreativeVersion>(`${base}/versions/${id}/storyboard`, { redraw_actor: true, actor_prompt: actorPrompt || undefined, face_id: faceId })
      .then((r) => r.data),
  approveStoryboard: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/storyboard/approve`).then((r) => r.data),
  /** The end card preview made again over its own still: new words, contacts or logo plate, nothing redrawn or charged. */
  recomposeEndCard: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/end-card-preview`).then((r) => r.data),
  /** Places the scenes again from the current address and landmarks; only moved scenes are drawn again. */
  resetSettings: (id: string) =>
    apiClient.post<{ version: CreativeVersion; changed: number }>(`${base}/versions/${id}/settings`).then((r) => r.data),
  /** Approves the generation plan the quote showed (and the storyboard with it). */
  approvePlan: ({ id, fingerprint }: { id: string; fingerprint: string }) =>
    apiClient.post<CreativeVersion>(`${base}/versions/${id}/storyboard/approve`, { plan_fingerprint: fingerprint }).then((r) => r.data),
  /** The end card's contacts as caption lines (marketflow-api creative.ContactLines). */
  captionContacts: (id: string) => apiClient.get<{ lines: string[] }>(`${base}/versions/${id}/caption-contacts`).then((r) => r.data.lines),
  quote: (id: string) => apiClient.get<VideoAdQuote>(`${base}/versions/${id}/quote`).then((r) => r.data),
  /** One video's own budget in USD before its render (0 goes back to the standard limit). */
  setBudget: ({ id, budgetUSD }: { id: string; budgetUSD: number }) =>
    apiClient.post(`${base}/versions/${id}/budget`, { budget_usd: budgetUSD }).then(() => undefined),
  render: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/render`).then((r) => r.data),
  /** A failed video ad runs again from the step that failed (script or render), on the same version. */
  retry: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/retry`).then((r) => r.data),
  revision: (id: string) => apiClient.post<CreativeVersion>(`${base}/versions/${id}/revision`).then((r) => r.data),
  /**
   * Hook B of a finished video for a paid A/B test (marketflow-api creative/hook_variant.go): a
   * revision opening on another hook, reviewed and priced like any other revision.
   */
  hookVariant: ({ id, hook }: { id: string; hook: string }) =>
    apiClient.post<CreativeVersion>(`${base}/versions/${id}/hook-variant`, { hook }).then((r) => r.data),
  /** A story series or episode cover poster from the cast key art (creative/story_cover.go). */
  storyCover: ({ briefId, ...body }: { briefId: string; scope: "series" | "episode"; tier?: "standard" | "premium"; format?: string }) =>
    apiClient.post<CreativeVersion>(`${base}/briefs/${briefId}/story-cover`, body).then((r) => r.data),
  /**
   * Changes one scene (marketflow-api creative/scene_change.go): without confirm, the new visual and
   * the cost; with confirm, the still is drawn again and, for a finished video, the scene is remade
   * in a revision that reuses every other scene.
   */
  changeScene: ({ id, sceneId, ...body }: { id: string; sceneId: string } & SceneChangeInput) =>
    apiClient
      .post<SceneChangeResult>(`${base}/versions/${id}/scenes/${encodeURIComponent(sceneId)}/change`, body, { timeout: SCENE_CHANGE_TIMEOUT_MS })
      .then((r) => r.data),
  voices: () =>
    aiClient.get<{ voices: Voice[]; deliveries: DeliveryOption[]; sound_samples?: SoundSamples }>("/api/v1/os/creative/voices").then((r) => r.data),
  /** The size a new video ad gets when the owner leaves it alone (the business's, else the platform's). */
  videoDefaults: (objective?: string) =>
    apiClient
      .get<{ format: PosterFormat; voice_accent?: string; tactics?: string[] }>(`${base}/video-defaults`, { params: objective ? { objective } : undefined })
      .then((r) => r.data),
  adTemplates: () =>
    apiClient.get<AdTemplateList>(`${base}/ad-templates`).then((r) => ({ templates: r.data.templates ?? [], defaults: r.data.defaults ?? {} })),
};

export const VIDEO_KINDS: { value: VideoKind; label: string; hint: string }[] = [
  { value: "template", label: "Your photos", hint: "Your photos and clips with music, and a voice-over if you choose one. About 12 credits for 30 s." },
  { value: "presenter", label: "Presenter", hint: "A presenter talks to camera; product scenes move. Priced scene by scene." },
  { value: "presenter_premium", label: "Premium presenter", hint: "Sharper presenter video at 720p. Priced scene by scene." },
];

/** The plan feature each kind of video needs (marketflow-api creative.VideoFeature). */
export const VIDEO_KIND_FEATURE: Record<VideoKind, string> = {
  template: "ai_video_template",
  presenter: "ai_video_presenter",
  presenter_premium: "ai_video_presenter_premium",
};

export const SHOT_LABEL: Record<Shot, string> = {
  presenter: "Presenter",
  product_clip: "Product",
  product_scene: "Product in a scene",
  b_roll: "Scene",
  owner_footage: "Your clip",
  end_card: "End card",
};

export const DELIVERIES: { value: Delivery; label: string }[] = [
  { value: "ad", label: "Advert" },
  { value: "ugc", label: "Casual" },
  { value: "kids", label: "Kids" },
  { value: "story", label: "Story" },
  { value: "info", label: "Explainer" },
];
