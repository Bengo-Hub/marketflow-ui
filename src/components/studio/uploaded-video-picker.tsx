"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { studioExtrasApi, type UploadedVideo, type UploadUse } from "@/lib/api/studio-extras";

/**
 * The business's uploaded (compressed) videos as quick picks: the video ad's clips, a
 * testimonial's video. Uploads made for this use come first; the others follow.
 */
export function UploadedVideoPicker({
  use,
  picked,
  onPick,
  label = "From your uploads",
  skip = [],
}: {
  use: UploadUse;
  picked?: (v: UploadedVideo) => boolean;
  onPick: (v: UploadedVideo) => void;
  label?: string;
  /** Uses not offered here (short clips already show as tiles in the picker). */
  skip?: UploadUse[];
}) {
  const list = useQuery({ queryKey: ["creative-uploads"], queryFn: () => studioExtrasApi.listUploads(), staleTime: 60_000 });
  const uploads = [...(list.data ?? [])].filter((v) => !skip.includes(v.use)).sort((a, b) => Number(b.use === use) - Number(a.use === use));
  if (!uploads.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      {/* A long upload name stays inside the form card: it is cut short with an ellipsis and
          shown whole on hover (owner, 2026-12-05: it ran into the storyboard area). */}
      <div className="flex min-w-0 max-w-full flex-wrap gap-1.5">
        {uploads.slice(0, 12).map((v) => {
          const on = picked?.(v) ?? false;
          const name = v.title || "Uploaded video";
          const secs = `${Math.round(v.duration_ms / 1000)} s`;
          return (
            <Button
              key={v.version_id}
              type="button"
              size="sm"
              variant={on ? "secondary" : "outline"}
              disabled={on}
              onClick={() => onPick(v)}
              title={`${name} (${secs})`}
              className="min-w-0 max-w-full"
            >
              <span className="min-w-0 truncate">{name}</span>
              <span className="shrink-0">({secs})</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
