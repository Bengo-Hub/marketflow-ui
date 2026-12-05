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
