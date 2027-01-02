import type { JobStatus, PublishJob } from "@/lib/api/publishing";

/** Which posts the calendar table shows: the next 30 days, or the last 30 or 90. */
export type CalendarRange = "upcoming" | "past30" | "past90";

export const RANGE_OPTIONS: { value: CalendarRange; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past30", label: "Last 30 days" },
  { value: "past90", label: "Last 90 days" },
];

const DAY = 24 * 60 * 60_000;

/**
 * The window the API is asked for (it allows up to 92 days) and its order: upcoming soonest
 * first, the past newest first. Upcoming starts an hour back so a post on its way right now
 * still shows. Times are rounded to the minute so the query key stays stable between renders.
 */
export function rangeWindow(range: CalendarRange, now = Date.now()): { from: string; to: string; order: "asc" | "desc" } {
  const t = Math.floor(now / 60_000) * 60_000;
  if (range === "upcoming") {
    return { from: new Date(t - 60 * 60_000).toISOString(), to: new Date(t + 30 * DAY).toISOString(), order: "asc" };
  }
  const days = range === "past30" ? 30 : 90;
  return { from: new Date(t - days * DAY).toISOString(), to: new Date(t + 60_000).toISOString(), order: "desc" };
}

/** The status chips above the table; "on its way" covers the two in-flight states. */
export const STATUS_CHIPS: { value: string; label: string; statuses: JobStatus[] }[] = [
  { value: "pending", label: "Scheduled", statuses: ["pending"] },
  { value: "uploading,processing", label: "On its way", statuses: ["uploading", "processing"] },
  { value: "published", label: "Posted", statuses: ["published"] },
  { value: "failed", label: "Failed", statuses: ["failed"] },
  { value: "cancelled", label: "Cancelled", statuses: ["cancelled"] },
  { value: "deleted_on_platform", label: "Deleted from platform", statuses: ["deleted_on_platform"] },
];

/** The number of posts behind a chip, from the API's per-status counts. */
export function chipCount(counts: Partial<Record<JobStatus, number>> | undefined, statuses: JobStatus[]): number {
  return statuses.reduce((n, s) => n + (counts?.[s] ?? 0), 0);
}

export function totalCount(counts: Partial<Record<JobStatus, number>> | undefined): number {
  return Object.values(counts ?? {}).reduce((n, v) => n + (v ?? 0), 0);
}

/** A record mid-upload cannot be deleted (the API refuses it): it must finish or be cancelled. */
export function canDeleteRecord(j: Pick<PublishJob, "status">): boolean {
  return j.status !== "uploading" && j.status !== "processing";
}

/** What a post offers in its menu, for someone who is not the restricted app reviewer. */
export function jobActions(j: Pick<PublishJob, "status" | "planned_at" | "waiting_in_tiktok">, now = Date.now()) {
  return {
    edit: j.status === "pending",
    move: j.status === "pending" && new Date(j.planned_at).getTime() > now,
    retry: j.status === "failed",
    cancel: j.status === "pending" || j.status === "uploading" || j.waiting_in_tiktok === true,
    remove: canDeleteRecord(j),
  };
}

/** The delete confirmation: a post on the platform stays there, only MarketFlow's record goes. */
export function deleteRecordText(count: number, published: boolean, onTikTok = false): string {
  const what = count === 1 ? "This post record is" : `These ${count} post records are`;
  if (!published) return `${what} removed from MarketFlow for good. This cannot be undone.`;
  // TikTok gives apps no way to delete a post (owner 2026-12-02: the video stayed on TikTok).
  const tiktok = onTikTok
    ? " TikTok does not let any app delete a post, so a TikTok video stays on TikTok until you delete it in the TikTok app (open the video, tap the three dots, then Delete)."
    : "";
  return `${what} removed from MarketFlow only, for good. A post already on the platform stays there; use Delete from platform first where it is offered.${tiktok}`;
}
