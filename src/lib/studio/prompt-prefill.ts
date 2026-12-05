/**
 * The owner's own words from the Studio box (owner test 2026-12-03): the brief keeps the form's
 * fields, and the video ad form starts from what the words already say (length, presenter, the
 * presenter's description, shape when written). Kept in this browser for the brief just made;
 * nothing starts on its own. The brief also keeps the words as metadata.request (brief-choices.ts).
 */
export interface PromptPrefill {
  seconds?: 15 | 30 | 45 | 60;
  presenter?: boolean;
  actor?: string;
  format?: "1920x1080" | "1080x1920" | "1080x1080";
}

const LENGTHS = [15, 30, 45, 60] as const;

export function parsePromptPrefill(text: string): PromptPrefill {
  const t = text.trim();
  const out: PromptPrefill = {};
  const sec = t.match(/\b(\d{1,3})\s*-?\s*(?:s|sec|secs|seconds?|sekunde)\b/i);
  if (sec) {
    const n = Number(sec[1]);
    out.seconds = LENGTHS.reduce((best, l) => (Math.abs(l - n) < Math.abs(best - n) ? l : best), 30 as (typeof LENGTHS)[number]);
  }
  if (/\bpresenter\b|talking to (?:the )?camera/i.test(t)) out.presenter = true;
  const actor = t.match(/presenter:\s*([^.]{10,300})/i);
  if (actor) out.actor = actor[1].trim().slice(0, 300);
  if (/\blandscape\b|16:9|horizontal/i.test(t)) out.format = "1920x1080";
  else if (/\bvertical\b|portrait|9:16|reels?|shorts|tiktok/i.test(t)) out.format = "1080x1920";
  else if (/\bsquare\b|1:1/i.test(t)) out.format = "1080x1080";
  return out;
}

/** The video form's settings a handoff brought (marketflow-ai make_media.go videoPrefill). */
export interface VideoPrefill extends PromptPrefill {
  kind?: "template" | "presenter" | "presenter_premium";
  delivery?: "ad" | "ugc" | "kids" | "story" | "info";
  approach?: string;
  language?: "en" | "sw" | "mix";
}

const KINDS = ["template", "presenter", "presenter_premium"] as const;
const DELIVERY_CODES = ["ad", "ugc", "kids", "story", "info"] as const;
const LANGS = ["en", "sw", "mix"] as const;

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : undefined;

/**
 * Where the video form starts for a brief: the words typed in this browser first, else what a
 * Team, chat or WhatsApp handoff kept on the brief (metadata.video_prefill, and the owner's words
 * in metadata.request). One writer, the Studio's, then writes the script (owner, 2026-12-05).
 */
export function videoPrefillFor(briefId: string, metadata: Record<string, unknown> | null | undefined): VideoPrefill {
  const typed = briefPromptPrefill(briefId);
  const m = metadata ?? {};
  const kept = (m.video_prefill && typeof m.video_prefill === "object" ? m.video_prefill : {}) as Record<string, unknown>;
  const words = typeof m.request === "string" ? parsePromptPrefill(m.request) : {};
  const out: VideoPrefill = { ...words };
  const sec = Number(kept.seconds);
  if (Number.isFinite(sec) && sec > 0) {
    out.seconds = LENGTHS.reduce((best, l) => (Math.abs(l - sec) < Math.abs(best - sec) ? l : best), 30 as (typeof LENGTHS)[number]);
  }
  out.kind = oneOf(KINDS, kept.kind);
  if (out.kind && out.kind !== "template") out.presenter = true;
  out.delivery = oneOf(DELIVERY_CODES, kept.delivery);
  out.language = oneOf(LANGS, kept.language);
  if (typeof kept.approach === "string" && kept.approach.trim()) out.approach = kept.approach.trim().slice(0, 60);
  // The owner's own typing in this browser wins over what was kept.
  return { ...out, ...typed };
}

const key = (briefId: string) => `mf-brief-prompt:${briefId}`;

export function rememberBriefPrompt(briefId: string, text: string) {
  try {
    if (text.trim()) sessionStorage.setItem(key(briefId), text.trim().slice(0, 2000));
  } catch {
    // storage off: the form starts from its defaults
  }
}

export function briefPromptPrefill(briefId: string): PromptPrefill {
  try {
    const t = sessionStorage.getItem(key(briefId));
    return t ? parsePromptPrefill(t) : {};
  } catch {
    return {};
  }
}
