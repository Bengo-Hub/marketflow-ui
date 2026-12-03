import type { CreativeBrief, CreativeVersion } from "@/lib/api/creative";
import { videoParts } from "@/lib/api/video-ads";

/**
 * The guided media journey on a Studio brief (item 38, owner 2026-12-03): Idea, Pictures, Script,
 * Preview, Video or poster, Approve, Post / Boost / Run ads. The state is read from the brief and
 * its versions only; nothing new is stored. Finished steps are ticked and only the next step is
 * highlighted, with a plain line saying what to press.
 */

export type JourneyKey = "idea" | "pictures" | "script" | "preview" | "make" | "approve" | "publish";
export type StepState = "done" | "current" | "busy" | "todo";

export interface JourneyStep {
  key: JourneyKey;
  label: string;
  state: StepState;
}

export interface Journey {
  steps: JourneyStep[];
  /** The step to do now. */
  current: JourneyKey;
  /** What to press now, in plain words. */
  next: string;
  /** The tab the next step lives on. */
  tab: "poster" | "video";
  /** The version the next step is about, when there is one. */
  versionId?: string;
}

const ORDER: JourneyKey[] = ["idea", "pictures", "script", "preview", "make", "approve", "publish"];

const LIVE = (v: CreativeVersion) => v.status !== "rejected" && v.status !== "superseded";

/** The newest live version of a kind. */
function latest(versions: CreativeVersion[], video: boolean): CreativeVersion | undefined {
  return versions
    .filter((v) => LIVE(v) && (video ? v.kind === "video_ad" : v.kind === "poster"))
    .sort((a, b) => b.version_no - a.version_no || b.created_at.localeCompare(a.created_at))[0];
}

/**
 * Which step the brief is on. `tab` is the tab the owner has open (or asked for in the link); with
 * no version yet the journey follows it, otherwise it follows the version furthest along.
 */
export function deriveJourney(brief: Pick<CreativeBrief, "offering" | "metadata" | "edges">, tab: "poster" | "video" = "poster"): Journey {
  const versions = brief.edges?.versions ?? [];
  const video = latest(versions, true);
  const poster = latest(versions, false);
  // The version to follow: the one on the open tab, else whichever exists.
  const lead = (tab === "video" ? video ?? poster : poster ?? video) ?? undefined;
  const isVideo = lead ? lead.kind === "video_ad" : tab === "video";
  const hasPictures = (brief.offering?.photo_urls?.length ?? 0) > 0 || !!lead;

  // How far along the lead version is: the index of the first step not done yet.
  let at: number;
  let busy = false;
  let next: string;
  if (!lead) {
    at = hasPictures ? 2 : 1;
    next = hasPictures
      ? isVideo
        ? "Check the pictures, then press Write the script."
        : "Check the pictures and words, then press Make the poster."
      : "Add pictures: tick the ones found for you, or press Find more pictures or Upload from phone.";
  } else if (isVideo) {
    const parts = videoParts(lead);
    const rendered = lead.status === "ready" || lead.status === "approved";
    if (lead.status === "approved") {
      at = 6;
      next = "Press Post to choose your pages and the best time, or Run ads.";
    } else if (rendered) {
      at = 5;
      next = "Watch the video, then press Approve.";
    } else if (parts.stage === "render") {
      at = 4;
      busy = lead.status === "queued" || lead.status === "rendering";
      next = lead.status === "failed" ? "The video was not made. Press Try again; nothing was charged." : "Your video is being made. This page updates by itself.";
    } else if (parts.stage === "storyboard" && (lead.status === "queued" || lead.status === "rendering")) {
      at = 3;
      busy = true;
      next = "The storyboard pictures are being drawn. This page updates by itself.";
    } else if (parts.storyboard?.approved_at) {
      at = 4;
      next = "Approve the generation plan, then press Render.";
    } else if (parts.storyboard) {
      at = 3;
      next = "Look at one picture per scene, then press Approve the storyboard.";
    } else if (lead.status === "script_ready") {
      at = 2;
      next = "Read the script, change any words, then press Make the storyboard.";
    } else if (lead.status === "failed") {
      at = 2;
      next = "The script could not be written. Press Write the script again; nothing was charged.";
    } else {
      at = 2;
      busy = true;
      next = "The script is being written. This page updates by itself.";
    }
  } else {
    if (lead.status === "approved") {
      at = 6;
      next = "Press Post to choose your Facebook and Instagram pages and the best time.";
    } else if (lead.status === "ready") {
      at = 5;
      next = "Look at the poster, then press Approve.";
    } else if (lead.status === "failed") {
      at = 4;
      next = "The poster was not made. Change the words or pictures and press Make the poster again.";
    } else {
      at = 4;
      busy = true;
      next = "Your poster is being made. It takes a few seconds.";
    }
  }

  const steps: JourneyStep[] = ORDER.map((key, i) => ({
    key,
    label: labelFor(key, lead ? isVideo : null),
    state: i < at ? "done" : i === at ? (busy ? "busy" : "current") : "todo",
  }));
  return { steps, current: ORDER[at], next, tab: isVideo ? "video" : "poster", versionId: lead?.id };
}

function labelFor(key: JourneyKey, isVideo: boolean | null): string {
  switch (key) {
    case "idea":
      return "Idea";
    case "pictures":
      return "Pictures";
    case "script":
      return isVideo === false ? "Words" : "Script";
    case "preview":
      return "Preview";
    case "make":
      return isVideo === null ? "Video or poster" : isVideo ? "Video" : "Poster";
    case "approve":
      return "Approve";
    case "publish":
      return "Post / Boost / Run ads";
  }
}

/** The step index, for "did the journey move forward" checks. */
export function stepIndex(key: JourneyKey): number {
  return ORDER.indexOf(key);
}
