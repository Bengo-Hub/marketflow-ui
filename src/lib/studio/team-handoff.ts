import { MEDIA_ACTIONS, type AskResponse } from "@/lib/api/marketing-os";
import { posterSeed, type PosterSeed } from "@/lib/studio/poster-seed";

/**
 * What a marketing team answer can hand to the Studio (item 38): a video request (the Studio writes its
 * script), a poster from a poster brief, or social posts to schedule. The team page and /chat
 * read the same thing, so every hand-off lands on the same Studio journey.
 */
export interface TeamHandoff {
  /** The run whose video request opens in the Studio with the form filled in (make-media). */
  videoRunId?: string;
  poster?: PosterSeed;
  posts: Record<string, unknown>[];
}

export function teamHandoff(res: Pick<AskResponse, "run_id" | "result"> | null | undefined): TeamHandoff {
  const r = res?.result;
  if (!r || r.route !== "done") return { posts: [] };
  const video = r.next_actions?.some((a) => MEDIA_ACTIONS.has(a.key) && a.available) && res?.run_id ? res.run_id : undefined;
  let poster: PosterSeed | undefined;
  const posts: Record<string, unknown>[] = [];
  for (const s of r.steps ?? []) {
    if (!poster && s.contract === "poster_brief") poster = posterSeed(s.output) ?? undefined;
    const out = s.output as Record<string, unknown> | undefined;
    if (Array.isArray(out?.posts)) posts.push(...(out.posts as Record<string, unknown>[]).filter((p) => p && typeof p === "object"));
  }
  return { videoRunId: video, poster, posts };
}
