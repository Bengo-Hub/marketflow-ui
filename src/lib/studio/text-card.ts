import type { CreativeBrief, CreativeVersion } from "@/lib/api/creative";
import { readPostSeed } from "@/lib/studio/post-seed";
import { readSeed } from "@/lib/studio/poster-seed";

/** The words a text card is drawn from; empty means the server takes the team post's caption. */
export interface TextCardWords {
  headline?: string;
  subline?: string;
  cta?: string;
}

const MAX_LINE = 200;
const clip = (s: string | undefined) => (s ?? "").trim().slice(0, MAX_LINE);

/**
 * When "Make a text card" shows (decisions log 180): on any brief that has words but no picture
 * yet. A brief has no picture yet when none of its live versions (rejected and superseded left
 * out) is made, being made or waiting: only failed ones, or none at all. Its words are, in order,
 * the team post's caption (the server reads it), the team's poster brief, or the headline of its
 * newest version (a failed poster keeps its words). A brief with only a title has no words.
 * Returns the words to send, or null when the button does not show.
 */
export function textCardWords(brief: Pick<CreativeBrief, "metadata">, live: Pick<CreativeVersion, "status" | "copy" | "version_no">[]): TextCardWords | null {
  if (live.some((v) => v.status !== "failed")) return null;
  if (readPostSeed(brief.metadata)) return {};
  const seed = readSeed(brief.metadata);
  if (seed?.headline.trim()) return { headline: clip(seed.headline), subline: clip(seed.subline), cta: clip(seed.cta) };
  const newest = [...live].sort((a, b) => b.version_no - a.version_no).find((v) => (v.copy?.headline ?? "").trim() !== "");
  if (newest) return { headline: clip(newest.copy?.headline), subline: clip(newest.copy?.subline), cta: clip(newest.copy?.cta) };
  return null;
}
