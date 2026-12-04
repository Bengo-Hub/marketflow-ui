"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { studioExtrasApi, UPLOAD_MAX_BYTES, UPLOAD_MAX_SECONDS, type UploadTicket, type UploadUse } from "@/lib/api/studio-extras";

export interface Picked {
  file: File;
  width: number;
  height: number;
  seconds: number;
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

const USES: { value: UploadUse; label: string; hint: string }[] = [
  { value: "post", label: "Post it", hint: "Post or boost it on your pages like a made ad." },
  { value: "scene", label: "Ad scene", hint: "A short clip (up to 30 seconds) to use as a scene in a made ad." },
  { value: "testimonial", label: "Testimonial", hint: "A customer's review video for your profile and ads." },
];

/**
 * "Upload a video" (owner 2026-11-30): the file goes straight to storage, then MarketFlow
 * compresses it once the way video sites do (smaller, same look, within 1080p and 30 fps) and
 * deletes the original. It shows in the Studio like any video, ready to post. Free.
 */
export function UploadVideoForm({ onDone }: { onDone: (briefId?: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [title, setTitle] = useState("");
  const [use, setUse] = useState<UploadUse>("post");
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState("");

  const choose = async (file?: File) => {
    setProblem("");
    setPicked(null);
    if (!file) return;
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
    const contentType = picked.file.type || "video/mp4";
    try {
      const t = await studioExtrasApi.startUpload({
        title: title.trim(),
        filename: picked.file.name,
        content_type: contentType,
        size: picked.file.size,
        width: picked.width,
        height: picked.height,
        use,
        duration_ms: Math.round(picked.seconds * 1000),
      });
      const parts = await sendFile(t, picked.file, contentType, setProgress);
      await studioExtrasApi.completeUpload(t.version_id, parts);
      toast.success("Uploaded. MarketFlow is compressing it; it shows in the Studio when ready.");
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
        <Field label="Video" hint={`Up to 1 GB and ${UPLOAD_MAX_SECONDS} seconds. It is made smaller without losing its look, and the original is deleted.`}>
          <Input ref={input} type="file" accept="video/*" disabled={busy} onChange={(e) => void choose(e.target.files?.[0])} />
        </Field>
        {picked && (
          <p className="text-sm text-muted-foreground">
            {picked.width}x{picked.height}, {Math.round(picked.seconds)} s, {(picked.file.size / 1024 / 1024).toFixed(1)} MB
          </p>
        )}
        <Field label="Name" htmlFor="upload-title" hint="Only you see this.">
          <Input id="upload-title" value={title} maxLength={160} disabled={busy} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="What is it for?" hint={USES.find((u) => u.value === use)?.hint}>
          <CapsuleTabs label="What is it for?" value={use} onChange={setUse} options={USES.map(({ value, label }) => ({ value, label }))} />
        </Field>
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
