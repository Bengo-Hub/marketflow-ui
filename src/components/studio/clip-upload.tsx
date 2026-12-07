"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Film, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { readVideo, sendFile } from "@/components/studio/upload-video-form";
import { apiErrorMessage } from "@/lib/api/errors";
import { studioExtrasApi, type InputItem, type InputSpace, type UploadUse } from "@/lib/api/studio-extras";

/** The file types phones and laptops record that a clip may be. */
export const CLIP_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";

export const inputSpaceKey = ["creative-inputs"] as const;

/** Fallback clip limits while the space has not been read (marketflow-api creative.clip_uploads). */
export const DEFAULT_CLIP = { max_seconds: 60, max_mb: 200 };

/**
 * Why a clip cannot be uploaded, or "" when it can: too long, too big or another type. The
 * server checks the same limits again.
 */
export function clipProblem(file: { size: number; type: string; name: string }, seconds: number, rules = DEFAULT_CLIP): string {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  const typeOk = ["video/mp4", "video/quicktime", "video/webm"].includes(file.type) || ["mp4", "mov", "webm"].includes(ext);
  if (!typeOk) return "Choose an MP4, MOV or WebM video.";
  if (file.size > rules.max_mb * 1024 * 1024) return `This clip is over ${rules.max_mb} MB. Trim it or record a shorter one.`;
  if (!(seconds > 0)) return "This clip's length could not be read. Try another file.";
  if (seconds > rules.max_seconds + 0.5) return `This clip is ${Math.round(seconds)} seconds. Up to ${rules.max_seconds} seconds can be used.`;
  return "";
}

/**
 * "Upload a clip": a short video from the phone or laptop goes straight to storage, is compressed
 * once (the same job as any uploaded video) and then shows as a clip tile. Free, within the plan's
 * space and daily uploads.
 */
export function ClipUploadButton({
  use = "scene",
  label = "Upload a clip",
  onUploaded,
}: {
  use?: Extract<UploadUse, "scene" | "remix">;
  label?: string;
  /** Called once the file is sent, with the upload's version id (the clip is ready a little later). */
  onUploaded?: (versionId: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const space = useQuery({ queryKey: inputSpaceKey, queryFn: studioExtrasApi.inputSpace, staleTime: 60_000 });
  const [progress, setProgress] = useState<number | null>(null);

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const v = await readVideo(file);
      const problem = clipProblem(file, v.seconds, space.data?.clip ?? DEFAULT_CLIP);
      if (problem) throw new Error(problem);
      const contentType = file.type || "video/mp4";
      setProgress(0);
      const t = await studioExtrasApi.startUpload({
        title: file.name.replace(/\.[^.]+$/, "").slice(0, 160) || "Clip",
        filename: file.name,
        content_type: contentType,
        size: file.size,
        width: v.width,
        height: v.height,
        use,
        duration_ms: Math.round(v.seconds * 1000),
      });
      const parts = await sendFile(t, file, contentType, setProgress);
      await studioExtrasApi.completeUpload(t.version_id, parts);
      return t.version_id;
    },
    onSuccess: (id) => {
      toast.success("Clip uploaded. It is being prepared and shows here in about a minute.");
      void qc.invalidateQueries({ queryKey: inputSpaceKey });
      void qc.invalidateQueries({ queryKey: ["creative-uploads"] });
      onUploaded?.(id);
    },
    onError: (e) => toast.error(e instanceof Error && !("response" in e) ? e.message : apiErrorMessage(e, "The clip could not be uploaded.")),
    onSettled: () => setProgress(null),
  });

  const rules = space.data?.clip ?? DEFAULT_CLIP;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={CLIP_ACCEPT}
        className="hidden"
        aria-label="Choose a video clip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) upload.mutate(f);
        }}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={upload.isPending}
        title={`Up to ${rules.max_seconds} seconds and ${rules.max_mb} MB; MP4, MOV or WebM`}
        onClick={() => input.current?.click()}
      >
        {upload.isPending ? <Loader2 className="size-4 animate-spin" /> : <Film className="size-4" />}
        {upload.isPending ? (progress !== null ? `Uploading ${Math.round(progress * 100)}%` : "Checking...") : label}
      </Button>
    </>
  );
}

/** "120 MB of 500 MB" style figure. */
export function spaceLine(s: Pick<InputSpace, "used_mb" | "limit_mb">): string {
  return s.limit_mb > 0 ? `Your uploads take ${s.used_mb} MB of your plan's ${s.limit_mb} MB.` : `Your uploads take ${s.used_mb} MB.`;
}

/** What happens to one upload, in plain words. */
export function itemState(it: InputItem, recycles: boolean): string {
  if (it.keep) return "Kept";
  if (it.in_use) return "In use";
  if (!recycles) return it.used_at ? "Used" : "Not used yet";
  return it.used_at ? "Used: deleted first when space runs low" : "Not used yet";
}

/**
 * The space device uploads take and the rule for deleting used ones, with a Keep box for each
 * upload (owner, 2026-12-03).
 */
export function InputSpaceNote() {
  const qc = useQueryClient();
  const space = useQuery({ queryKey: inputSpaceKey, queryFn: studioExtrasApi.inputSpace, staleTime: 60_000 });
  const keep = useMutation({
    mutationFn: ({ it, on }: { it: InputItem; on: boolean }) => studioExtrasApi.keepInput(it.kind, it.id, on),
    onSuccess: () => void qc.invalidateQueries({ queryKey: inputSpaceKey }),
    onError: (e) => toast.error(apiErrorMessage(e, "That upload could not be changed just now.")),
  });
  const s = space.data;
  if (!s) return null;
  return (
    <details className="rounded-xl border px-3 py-2 text-xs text-muted-foreground">
      <summary className="cursor-pointer">{spaceLine(s)}</summary>
      <p className="mt-2">{s.rule}</p>
      {s.items.length > 0 && (
        <ul className="mt-2 space-y-1">
          {s.items.map((it) => (
            <li key={`${it.kind}-${it.id}`} className="flex min-h-9 items-center gap-2">
              <Checkbox
                checked={it.keep}
                disabled={keep.isPending}
                aria-label={`Keep ${it.name || it.kind}`}
                onCheckedChange={(on) => keep.mutate({ it, on: on === true })}
              />
              <span className="min-w-0 flex-1 truncate text-foreground">
                {it.kind === "clip" ? "Clip" : "Picture"}: {it.name || "untitled"}
              </span>
              <span>{Math.max(1, Math.round(it.bytes / (1024 * 1024)))} MB</span>
              <span className="hidden sm:inline">{itemState(it, s.recycles)}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
