"use client";

import type { PlannedPost } from "@/lib/api/publishing";

const RENDITION_WORDS: Record<string, string> = {
  original: "as made",
  vertical_copy: "as its 9:16 copy",
  fitted: "fitted to the frame",
};

/** The line for one channel: what it gets and the caption's length against its limit. */
export function channelLine(p: PlannedPost): string {
  const r = p.rendition;
  const size = r?.width && r?.height ? ` (${r.width} x ${r.height})` : "";
  const shape = r ? `${RENDITION_WORDS[r.kind] ?? r.kind}${size}` : "as made";
  const text = p.text_limit ? `caption ${p.text_length ?? 0} of ${p.text_limit}` : `caption ${p.text_length ?? 0} characters`;
  return `${p.display_name}: ${shape}, ${text}`;
}

/**
 * Where an approved post goes, from the same post plan and schedule (cross-posting, first step):
 * each channel's rendition and caption length.
 */
export function PostPlanChannels({ posts }: { posts: PlannedPost[] | undefined }) {
  if (!posts || posts.length === 0) return null;
  return (
    <div className="space-y-1 rounded-xl border border-border p-3">
      <p className="text-xs font-medium">How each channel gets it</p>
      <ul className="space-y-0.5 text-xs text-muted-foreground">
        {posts.map((p) => {
          const over = !!p.text_limit && (p.text_length ?? 0) > p.text_limit;
          return (
            <li key={p.connected_account_id} className={over ? "font-semibold text-destructive" : undefined}>
              {channelLine(p)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
