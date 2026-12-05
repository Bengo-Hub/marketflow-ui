import type { HookScore } from "@/lib/api/video-ads";

/** Voice tags at the start of a line ("[warm] "), kept when the opening changes. */
const LEAD_TAGS = /^\s*(\[[^\]]*\]\s*)*/;

/**
 * The voice-over with its first sentence replaced by the hook, keeping any leading voice tags
 * (the same rule as marketflow-ai's openWith, so a swapped hook reads as the writer's would).
 */
export function openWithHook(voiceover: string, hook: string): string {
  const line = hook.replace(/\[[^\]]*\]/g, "").trim();
  if (!line) return voiceover;
  const opening = /[.?!]$/.test(line) ? line : `${line}.`;
  const tags = voiceover.match(LEAD_TAGS)?.[0] ?? "";
  let rest = voiceover.slice(tags.length).trim();
  const end = rest.search(/[.?!]/);
  rest = end >= 0 ? rest.slice(end + 1).trim() : "";
  return [tags.trim(), opening, rest].filter(Boolean).join(" ");
}

/** The hooks, best first, for the script review. */
export function rankedHooks(list: HookScore[]): HookScore[] {
  return list.filter((h) => h.hook.trim() !== "").sort((a, b) => b.score - a.score);
}

/** Whether the voice-over already opens on this hook. */
export function opensWith(voiceover: string, hook: string): boolean {
  const norm = (s: string) => s.replace(/\[[^\]]*\]/g, "").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
  const h = norm(hook);
  return h !== "" && norm(voiceover).startsWith(h);
}
