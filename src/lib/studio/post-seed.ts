import type { PosterSeed } from "@/lib/studio/poster-seed";

/**
 * One marketing team post opened in the Studio (item 36, owner 2026-12-03). "Schedule these
 * posts" makes each post a draft brief with metadata.post_seed: the caption to post, what the
 * picture shows, and the facts the writer could not confirm. The owner picks the picture (the
 * asset picker), approves the poster, and schedules it in the usual publish dialog. Nothing is
 * posted without the owner's press. marketflow-api cleans the seed again (cleanPostSeed).
 */
export interface PostSeed {
  caption: string;
  visual?: string;
  platform?: string;
  /** "Please confirm" questions: never part of the caption. */
  needs?: string[];
}

// "[NEED: ...]" marks a fact the writer could not confirm; it is shown apart as a question.
const needRe = /\s*\[NEED:\s*([^\]]+)\]/g;

/** A text without its "[NEED: ...]" notes, and the notes as questions. */
export function splitNeeds(text: string): { body: string; needs: string[] } {
  const needs = [...text.matchAll(needRe)].map((m) => m[1].trim());
  return { body: text.replace(needRe, "").replace(/[ \t]{2,}/g, " ").trim(), needs };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** A team post (platform, hook, text, visual) as a seed; null when it has no words to post. */
export function postSeed(post: Record<string, unknown>): PostSeed | null {
  const hook = splitNeeds(str(post.hook));
  const text = splitNeeds(str(post.text));
  const visual = splitNeeds(str(post.visual));
  // The hook leads the caption unless the text already starts with it.
  const caption = [hook.body && !text.body.startsWith(hook.body) ? hook.body : "", text.body].filter(Boolean).join("\n\n").slice(0, 2200);
  if (!caption) return null;
  const needs = [...new Set([...hook.needs, ...text.needs, ...visual.needs])].slice(0, 5);
  const platform = str(post.platform).trim().toLowerCase();
  return {
    caption,
    ...(visual.body ? { visual: visual.body.slice(0, 500) } : {}),
    ...(platform ? { platform } : {}),
    ...(needs.length ? { needs } : {}),
  };
}

/** The poster the post's picture starts from: what it shows, with the hook as the headline. */
export function posterSeedFromPost(seed: PostSeed, hook: string): PosterSeed {
  const headline = splitNeeds(hook).body.slice(0, 200);
  const format = seed.platform === "tiktok" ? "1080x1920" : seed.platform === "instagram" ? "1080x1350" : "1080x1080";
  return {
    prompt: (seed.visual || `A picture for this post: ${headline || seed.caption.slice(0, 200)}`).slice(0, 2000),
    headline,
    subline: "",
    cta: "",
    format,
  };
}

/** The brief's stored post seed, if any. */
export function readPostSeed(metadata: Record<string, unknown> | undefined): PostSeed | null {
  const s = metadata?.post_seed;
  if (!s || typeof s !== "object") return null;
  const o = s as Record<string, unknown>;
  const caption = str(o.caption).trim();
  if (!caption) return null;
  const needs = Array.isArray(o.needs) ? o.needs.filter((n): n is string => typeof n === "string" && n.trim() !== "") : [];
  return { caption, visual: str(o.visual) || undefined, platform: str(o.platform) || undefined, needs: needs.length ? needs : undefined };
}

/**
 * The caption a seeded post starts with: the post's own words, then the lines of the server's
 * caption (contacts, the lead page link) that the post does not already have.
 */
export function mergeCaption(seed: string, server: string | undefined): string {
  const have = seed.toLowerCase();
  const extra = (server ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !have.includes(l.toLowerCase()));
  return extra.length ? `${seed}\n\n${extra.join("\n")}` : seed;
}
