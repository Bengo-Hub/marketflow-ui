"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FeatureLock } from "@bengo-hub/shared-ui-lib/subscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui-kit";
import { ClipUploadButton } from "@/components/studio/clip-upload";
import { UploadedVideoPicker } from "@/components/studio/uploaded-video-picker";
import { apiErrorMessage } from "@/lib/api/errors";
import { marketingOsApi, type RemixStyle } from "@/lib/api/marketing-os";

const MAX_TACTICS = 4;

/** Plan feature codes (subscriptions-api plans_marketflow.go marketflowStudioFeatures; marketflow-api studio_gate.go). */
export const FEATURE_AD_TACTICS = "marketflow_ad_tactics";
export const FEATURE_AD_REMIX = "marketflow_ad_remix";
export const FEATURE_TEASER_SERIES = "marketflow_teaser_series";

export interface TacticsRemixValue {
  tactics: string[];
  remix?: RemixStyle;
}

/**
 * The owner's choice of marketing tactics for an ad (up to 4, each the honest form of a marketing
 * law) and an optional working ad to remix by its link: MarketFlow reads the post's structure and
 * style, never its words (owner, 2026-12-02).
 */
export function TacticsRemixFields({ value, onChange }: { value: TacticsRemixValue; onChange: (v: TacticsRemixValue) => void }) {
  const tactics = useQuery({ queryKey: ["os-tactics"], queryFn: marketingOsApi.tactics, staleTime: 60 * 60_000, retry: 1 });
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const read = useMutation({
    // A link, or one of the owner's own uploaded clips (video_url).
    mutationFn: (clip?: string) =>
      marketingOsApi.remix(clip ? { video_url: clip, notes: notes.trim() || undefined } : { url: link.trim(), notes: notes.trim() || undefined }),
    onSuccess: (res) => {
      const merged = Array.from(new Set([...value.tactics, ...(res.style.tactics ?? [])])).slice(0, MAX_TACTICS);
      onChange({ tactics: merged, remix: res.style });
      toast.success(res.partial ? "Read from your notes; the post itself could not be opened" : "Ad read: its structure and style will be followed");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The ad could not be read")),
  });

  const toggle = (key: string) => {
    const on = value.tactics.includes(key);
    if (!on && value.tactics.length >= MAX_TACTICS) {
      toast.info(`Choose at most ${MAX_TACTICS} tactics`);
      return;
    }
    onChange({ ...value, tactics: on ? value.tactics.filter((k) => k !== key) : [...value.tactics, key] });
  };

  const r = value.remix;
  return (
    <>
      <Field label="Tactics" hint="Optional. Pick up to 4 moves the ad should use; none lets the writer choose. Each keeps its honest limit.">
        {/* Lite and up (owner, 2026-12-03): the lock names the plan that adds it. */}
        <FeatureLock feature={FEATURE_AD_TACTICS} mode="badge">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tactics">
          {(tactics.data ?? []).map((t) => {
            const on = value.tactics.includes(t.key);
            return (
              <Button key={t.key} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} title={`${t.move} Limit: ${t.line}`} onClick={() => toggle(t.key)}>
                {t.label}
              </Button>
            );
          })}
          {tactics.isLoading && <span className="text-sm text-muted-foreground">Loading tactics...</span>}
        </div>
        </FeatureLock>
      </Field>
      <Field label="Remix a working ad" htmlFor="va-remix" hint="Optional. Paste the link of a post or ad that performs well (Instagram, Facebook, TikTok, YouTube). Only its structure and style are followed, never its words. Each plan includes a number of remixes a month.">
        <FeatureLock feature={FEATURE_AD_REMIX} mode="badge">
        <div className="flex flex-col gap-2">
          <Input id="va-remix" value={link} placeholder="https://www.instagram.com/p/..." onChange={(e) => setLink(e.target.value)} />
          <Input aria-label="What makes it work" value={notes} maxLength={300} placeholder="What makes it work (optional)" onChange={(e) => setNotes(e.target.value)} />
          <Button type="button" variant="outline" disabled={!/^https?:\/\//.test(link.trim()) || read.isPending} onClick={() => read.mutate(undefined)}>
            {read.isPending ? "Reading..." : "Read ad"}
          </Button>
          <p className="text-xs text-muted-foreground">Or remix a short clip from your phone or laptop: upload it, then pick it below once it is ready.</p>
          <div className="flex flex-wrap gap-2">
            <ClipUploadButton use="remix" label="Upload a clip to remix" />
          </div>
          <UploadedVideoPicker
            use="remix"
            skip={["post", "scene", "testimonial"]}
            label="Your clips to remix"
            onPick={(v) => !read.isPending && read.mutate(v.url)}
          />
        </div>
        </FeatureLock>
        {r && (
          <div className="mt-2 rounded-md border p-3 text-sm">
            <p className="font-medium">Following: {[r.format, r.hook_type].filter(Boolean).join(", ") || "this ad's shape"}</p>
            {r.shot_order && r.shot_order.length > 0 && <p className="text-muted-foreground">Scenes: {r.shot_order.join(" > ")}</p>}
            {r.pacing && <p className="text-muted-foreground">Pacing: {r.pacing}</p>}
            {r.cta_pattern && <p className="text-muted-foreground">Call to action: {r.cta_pattern}</p>}
            <Button type="button" variant="link" size="sm" className="px-0" onClick={() => onChange({ ...value, remix: undefined })}>
              Remove remix
            </Button>
          </div>
        )}
      </Field>
    </>
  );
}
