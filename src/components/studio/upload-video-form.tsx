"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { BuyCreditsBadge } from "@/components/billing/buy-credits-badge";
import { publishingApi } from "@/lib/api/publishing";
import { uploadPriceNote } from "@/lib/studio/upload-post";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { DEFAULT_CLIP, inputSpaceKey } from "@/components/studio/clip-upload";
import { POSTER_MAX_BYTES, studioExtrasApi, UPLOAD_MAX_BYTES, UPLOAD_MAX_SECONDS, type UploadTicket, type UploadUse } from "@/lib/api/studio-extras";

export interface Picked {
  file: File;
  width: number;
  height: number;
  seconds: number;
  /** A premade poster picture rather than a video. */
  image?: boolean;
}

/** Reads a video's shown size and length in the browser, before anything is sent. */
export function readVideo(file: File): Promise<Picked> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      resolve({ file, width: v.videoWidth, height: v.videoHeight, seconds: v.duration });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file can't be read as a video."));
    };
    v.src = url;
  });
}

/** One PUT of a body with progress; resolves with the ETag the bucket answered. */
function put(url: string, body: Blob, headers: Record<string, string>, onProgress: (sent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    // A presigned PUT's headers are part of its signature: send exactly the ones given.
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve(xhr.getResponseHeader("ETag") ?? "") : reject(new Error(`The upload stopped (${xhr.status}).`));
    xhr.onerror = () => reject(new Error("The upload stopped. Check your connection and try again."));
    xhr.send(body);
  });
}

/** Sends the file where the ticket says: one PUT, or its parts one after another. */
export async function sendFile(t: UploadTicket, file: File, contentType: string, onProgress: (fraction: number) => void) {
  if (t.url) {
    // The link was signed with these headers (the content type given at the start and the
    // bucket's cache rule); without them the bucket refuses the PUT.
    await put(t.url, file, t.headers ?? { "Content-Type": contentType }, (sent) => onProgress(sent / file.size));
    return [];
  }
  const size = t.part_size ?? 16 * 1024 * 1024;
  const parts: { number: number; etag: string }[] = [];
  for (const [i, url] of (t.part_urls ?? []).entries()) {
    const start = i * size;
    const etag = await put(url, file.slice(start, start + size), {}, (sent) => onProgress((start + sent) / file.size));
    parts.push({ number: i + 1, etag });
  }
  return parts;
}

/** Reads a picture's size in the browser, before anything is sent. */
export function readImage(file: File): Promise<Picked> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ file, width: img.naturalWidth, height: img.naturalHeight, seconds: 0, image: true });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file can't be read as a picture. Save it as a JPEG or PNG and try again."));
    };
    img.src = url;
  });
}

/** The picture types a premade poster can be (marketflow-api poster_upload.go). */
export const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"];

const USES: { value: UploadUse; label: string; hint: string }[] = [
  { value: "post", label: "Post it", hint: "Post or boost it on your pages like a made ad." },
  { value: "scene", label: "Ad scene", hint: "A short clip to use as a scene in a made ad." },
  { value: "testimonial", label: "Customer story", hint: "A customer's review video for your public page and ads." },
];

/**
 * "Upload a video or poster" (owner 2026-11-30, posters 2026-12-05): the file goes straight to
 * storage. A video is compressed once the way video sites do (smaller, same look, within 1080p and
 * 30 fps); a poster is cleaned (location and camera data removed) and sized for social feeds. The
 * original is deleted either way, and the upload itself is deleted once it is posted. Uploading is
 * free; posting it costs AI credits for each platform on a plan that does not include posting.
 */
export function UploadVideoForm({ onDone }: { onDone: (briefId?: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [useChoice, setUse] = useState<UploadUse>("post");
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  // A poster is uploaded to post it; scenes and testimonials are videos.
  const use: UploadUse = picked?.image ? "post" : useChoice;
  // The clip limit is the platform's setting (creative.clip_uploads), read with the upload space.
  const clipSpace = useQuery({ queryKey: inputSpaceKey, queryFn: studioExtrasApi.inputSpace, staleTime: 60_000, retry: false });
  const clipLimit = clipSpace.data?.clip?.max_seconds ?? DEFAULT_CLIP.max_seconds;
  const quote = useQuery({ queryKey: ["upload-quote"], queryFn: () => publishingApi.uploadQuote(), staleTime: 60_000, retry: false });
  const priceNote = use === "post" ? uploadPriceNote(quote.data) : "";
  const lowCredits = use === "post" && !!quote.data && !quote.data.included && quote.data.balance >= 0 && quote.data.balance < quote.data.credits_per_platform;

  const choose = async (file?: File) => {
    setProblem("");
    setPicked(null);
    if (!file) return;
    if (file.type.startsWith("image/")) {
      if (!POSTER_TYPES.includes(file.type)) return setProblem("A poster can be a JPEG, PNG or WebP picture. Save it as one of those and try again.");
      if (file.size > POSTER_MAX_BYTES) return setProblem(`This poster is over ${POSTER_MAX_BYTES / 1024 / 1024} MB. Save it smaller (a JPEG usually is) and try again.`);
      try {
        setPicked(await readImage(file));
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 160));
      } catch (e) {
        setProblem((e as Error).message);
      }
      return;
    }
    if (!file.type.startsWith("video/")) return setProblem("Choose a video, or a poster picture (JPEG, PNG or WebP).");
    if (file.size > UPLOAD_MAX_BYTES) return setProblem("This video is over 1 GB. Choose a shorter or smaller one.");
    try {
      const v = await readVideo(file);
      if (v.seconds > UPLOAD_MAX_SECONDS) return setProblem(`This video is ${Math.round(v.seconds)} seconds long. Up to ${UPLOAD_MAX_SECONDS} seconds can be used.`);
      setPicked(v);
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 160));
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  const upload = async () => {
    if (!picked) return;
    setProgress(0);
    const contentType = picked.file.type || (picked.image ? "image/jpeg" : "video/mp4");
    try {
      const t = await studioExtrasApi.startUpload({
        title: title.trim(),
        filename: picked.file.name,
        content_type: contentType,
        size: picked.file.size,
        width: picked.width,
        height: picked.height,
        use,
        ...(picked.image ? {} : { duration_ms: Math.round(picked.seconds * 1000) }),
      });
      const parts = await sendFile(t, picked.file, contentType, setProgress);
      await studioExtrasApi.completeUpload(t.version_id, parts);
      toast.success(
        picked.image
          ? "Uploaded. Your poster is ready in the Studio: approve it, then post it."
          : "Uploaded. MarketFlow is compressing it; it shows in the Studio when ready.",
      );
      onDone(t.brief_id);
    } catch (e) {
      setProgress(null);
      setProblem(apiErrorMessage(e, (e as Error).message || "The upload did not go through. Try again."));
    }
  };

  const busy = progress !== null;
  return (
    <>
      <div className="space-y-4">
        <Field
          label="Video or poster"
          hint={`A video up to 1 GB and ${UPLOAD_MAX_SECONDS} seconds, or a poster picture up to ${POSTER_MAX_BYTES / 1024 / 1024} MB. It is made ready for social media without losing its look, and the original is deleted.`}
        >
          <Input
            ref={input}
            type="file"
            accept={`video/*,${POSTER_TYPES.join(",")}`}
            aria-label="Video or poster"
            disabled={busy}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </Field>
        {picked && (
          <p className="text-sm text-muted-foreground">
            {picked.image ? "Poster, " : ""}
            {picked.width}x{picked.height}
            {picked.image ? "" : `, ${Math.round(picked.seconds)} s`}, {(picked.file.size / 1024 / 1024).toFixed(1)} MB
          </p>
        )}
        <Field label="Name" htmlFor="upload-title" hint="Only you see this.">
          <Input id="upload-title" value={title} maxLength={160} disabled={busy} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        {picked?.image ? (
          <p className="text-sm text-muted-foreground">A poster is uploaded to post it on Facebook and Instagram.</p>
        ) : (
          <Field label="What is it for?" hint={use === "scene" ? `A short clip (up to ${clipLimit} seconds) to use as a scene in a made ad.` : USES.find((u) => u.value === use)?.hint}>
            <CapsuleTabs label="What is it for?" value={use} onChange={setUse} options={USES.map(({ value, label }) => ({ value, label }))} />
          </Field>
        )}
        {priceNote && (
          <p className="text-sm text-muted-foreground" data-testid="upload-price">
            {priceNote} It is deleted from MarketFlow once it is posted.
          </p>
        )}
        {lowCredits && <BuyCreditsBadge inline message="You will need AI credits to post it." />}
        {busy && (
          <div className="space-y-1" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">Uploading {Math.round(progress * 100)}%</p>
          </div>
        )}
        {problem && <p className="text-sm text-destructive" role="alert">{problem}</p>}
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => onDone()}>Cancel</Button>
        <Button disabled={!picked || !title.trim() || busy} onClick={() => void upload()}>
          {busy ? "Uploading" : "Upload"}
        </Button>
      </DialogFooter>
    </>
  );
}
