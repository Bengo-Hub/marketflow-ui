import type { Offering } from "@/lib/api/creative";
import type { TodayPrompt } from "@/lib/api/today-prompts";
import { matchOffering } from "@/lib/studio/offering-match";

/** Why an offering is recommended for the autopilot: the day's market-research idea about it. */
export type Recommendation = { why: string };

const key = (o: Pick<Offering, "source" | "source_id">) => `${o.source}:${o.source_id}`;

/**
 * The catalogue items the "Made for you today" ideas name (picked from market research, seasonal
 * first), keyed source:source_id, each with the reason it was picked. Only a clear catalogue match
 * counts; an idea about something not in the catalogue recommends nothing.
 */
export function recommendedOfferings(ideas: TodayPrompt[] | undefined, catalogue: Offering[]): Map<string, Recommendation> {
  const out = new Map<string, Recommendation>();
  for (const idea of ideas ?? []) {
    const name = ideaOfferingName(idea);
    if (!name) continue;
    const found = sameName(name, catalogue) ?? clearMatch(name, idea, catalogue);
    if (!found) continue;
    const k = key(found);
    if (!out.has(k)) out.set(k, { why: (idea.why_today || idea.angle || idea.title || "").trim() });
  }
  return out;
}

/**
 * The offering an idea names, without the price the writer adds in brackets
 * ("AI Fundamentals (KES 14,000)" is "AI Fundamentals").
 */
export function ideaOfferingName(idea: Pick<TodayPrompt, "offering">): string {
  return (idea.offering ?? "").replace(/\s*\((?:KES|KSh|USD|US\$|\$)[^()]*\)\s*$/i, "").trim();
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/** A catalogue item with exactly this name, ignoring case and spacing. */
function sameName(name: string, catalogue: Offering[]): Offering | undefined {
  const n = norm(name);
  return catalogue.find((o) => norm(o.name) === n);
}

/** The matcher's clear pick, or the one asked-about option that starts with the idea's name. */
function clearMatch(name: string, idea: TodayPrompt, catalogue: Offering[]): Offering | undefined {
  const m = matchOffering({ offering: name, audience: idea.audience, text: idea.prompt }, catalogue);
  if (m.kind === "pick") return m.offering;
  if (m.kind === "ask") {
    const starts = m.options.filter((o) => norm(o.name).startsWith(norm(name)));
    if (starts.length === 1) return starts[0];
  }
  return undefined;
}

/**
 * The list the owner picks from: recommended items first, then the rest of the catalogue, then
 * anything found by search that is not already listed. Duplicates are dropped.
 */
export function pickList(catalogue: Offering[], found: Offering[], recommended: Map<string, Recommendation>): Offering[] {
  const seen = new Set<string>();
  const all: Offering[] = [];
  for (const o of [...catalogue, ...found]) {
    const k = key(o);
    if (seen.has(k)) continue;
    seen.add(k);
    all.push(o);
  }
  return [...all.filter((o) => recommended.has(key(o))), ...all.filter((o) => !recommended.has(key(o)))];
}

/** The recommended items a new autopilot starts with: only those with a photo, as a render needs one. */
export function defaultPicks(list: Offering[], recommended: Map<string, Recommendation>): Offering[] {
  return list.filter((o) => recommended.has(key(o)) && (o.photo_urls?.length ?? 0) > 0);
}

export { key as offeringPickKey };
