import { apiClient } from "./client";
import type { LockedFeature } from "./plan-limits";

/**
 * The auto-optimiser (marketflow-api adsetup/auto.go, owner 2026-11-30): free improvements MarketFlow
 * made on its own, each with Undo, and the changes that wait for the owner (those that change
 * spend are marked so). The API returns one record per change: its current status, and the
 * earlier tries that failed folded under it as attempts (a later success supersedes them).
 */
export type ChangeStatus = "applied" | "undone" | "failed" | "pending" | "approved" | "dismissed" | "expired" | "manual" | "resolved";

/** An earlier try of the same change, newest first ("checked" is a re-check that changed nothing). */
export interface OptimiserAttempt {
  at: string;
  status: ChangeStatus | "checked";
  error?: string;
}

/** A Google Ads page that opens in the right account and campaign. */
export interface OptimiserLink {
  label: string;
  url: string;
}

export interface OptimiserChange {
  id: string;
  at: string;
  /** When it was last tried; absent when it was tried once. */
  last_at?: string;
  platform: string;
  connected_account_id: string;
  campaign_id?: string;
  campaign_name?: string;
  kind: string;
  key: string;
  title: string;
  points?: string[];
  changes_spend: boolean;
  status: ChangeStatus;
  error?: string;
  can_undo: boolean;
  by?: string;
  attempts?: OptimiserAttempt[];
  /** What the owner does in Google Ads, in order (manual steps and refusals only the owner clears). */
  steps?: string[];
  links?: OptimiserLink[];
  /** What Approve does on a manual step MarketFlow can also do once approved (a new asset group). */
  approve_label?: string;
  /** The issue the record stands for (variants of one change fold into it). */
  group?: string;
  /** Pictures or videos the change is about (Google-made images, videos to upload). */
  media?: OptimiserMedia[];
  /** Google's recommendation type, on a recommendation's record. */
  rec_type?: string;
  /** Google's estimated impact of a recommendation (its words are in points too). */
  impact?: RecImpact;
  /** The platform is still taking the change after Try again; the log shows the result once it is there. */
  working?: boolean;
}

/** Google's estimate before and after a recommendation, in the account's currency. */
export interface RecMetrics {
  impressions?: number;
  clicks?: number;
  cost_micros?: number;
  conversions?: number;
  all_conversions?: number;
  video_views?: number;
}

export interface RecImpact {
  base: RecMetrics;
  potential: RecMetrics;
  currency?: string;
  current_budget?: number;
  recommended_budget?: number;
  cap_budget?: number;
}

/** One day's optimisation score (0 to 1). */
export interface ScorePoint {
  d: string;
  s: number;
}

/** A picture (url) or a YouTube video (label "youtu.be/<id>") shown on a change. */
export interface OptimiserMedia {
  url: string;
  label?: string;
}

export interface OptimiserLog {
  changes: OptimiserChange[];
  can_manage: boolean;
  /** When the account was last checked (the owner's Check now or the daily run). */
  last_checked_at?: string;
  /** What a higher plan adds to the optimiser. */
  locked?: LockedFeature[];
  /** Google's optimisation score, one point a day (with account_id; the campaign's with campaign_id). */
  score?: { account?: ScorePoint[]; campaign?: ScorePoint[] };
  /** How Google's no-spend recommendations are handled: on their own (auto) or approve first. */
  recommendation_mode?: "auto" | "approve";
}

/**
 * The latest score and its change over about a week, in percentage points (null without a point
 * seven or more days back).
 */
export function scoreTrend(points: ScorePoint[] | undefined): { latest: number; weekChange: number | null } | null {
  if (!points || points.length === 0) return null;
  const last = points[points.length - 1];
  const cut = new Date(`${last.d}T00:00:00Z`);
  cut.setUTCDate(cut.getUTCDate() - 7);
  const cutDay = cut.toISOString().slice(0, 10);
  const before = [...points].reverse().find((p) => p.d <= cutDay);
  return { latest: last.s * 100, weekChange: before ? Math.round((last.s - before.s) * 1000) / 10 : null };
}

/** A score trend in words: "97.4%, up 1.2 points on the week". */
export function scoreText(points: ScorePoint[] | undefined): string {
  const t = scoreTrend(points);
  if (!t) return "";
  const pct = `${t.latest.toFixed(1)}%`;
  if (t.weekChange === null) return pct;
  if (t.weekChange === 0) return `${pct}, unchanged on the week`;
  return `${pct}, ${t.weekChange > 0 ? "up" : "down"} ${Math.abs(t.weekChange).toFixed(1)} points on the week`;
}

/** The text on a change's Approve button: the server's label when it gives one. */
export const approveText = (c: OptimiserChange) => c.approve_label?.trim() || "Approve";

/** A media item as a thumbnail (an image) or a YouTube link. */
export function mediaItem(m: OptimiserMedia): { kind: "image" | "video"; href: string; label: string } {
  const label = m.label ?? "";
  const yt = /^youtu\.be\/([\w-]+)$/.exec(label.trim());
  if (yt) return { kind: "video", href: `https://youtu.be/${yt[1]}`, label: label.trim() };
  return { kind: "image", href: m.url, label };
}

const base = "/api/v1/ads-setup";

export const optimiserApi = {
  /** platform alone reads one platform's records of the business (the YouTube audit has no account id here). */
  log: (params: { account_id?: string; campaign_id?: string; platform?: string }) =>
    apiClient.get<OptimiserLog>(`${base}/optimise`, { params }).then((r) => r.data),
  act: (id: string, action: "undo" | "approve" | "dismiss") =>
    apiClient.post<OptimiserChange>(`${base}/optimise/${id}/${action}`).then((r) => r.data),
  runNow: (accountId: string) =>
    apiClient
      .post<{ ran: boolean; checked_at?: string; error?: string; working?: boolean }>(`${base}/${accountId}/optimise-now`)
      .then((r) => r.data),
  /** Try again on one refused change or manual step, now. */
  retry: (id: string) => apiClient.post<OptimiserChange>(`${base}/optimise/${id}/retry`).then((r) => r.data),
  /** Deletes a closed change for good (refused, dismissed, manual, fixed). */
  remove: (id: string) => apiClient.delete<{ deleted: number }>(`${base}/optimise/${id}`).then((r) => r.data),
};

/** Statuses Try again applies to. */
export const canRetry = (c: OptimiserChange) => c.status === "failed" || c.status === "manual";

/** Statuses Delete applies to (never a change that can still be undone). */
export const canDelete = (c: OptimiserChange) =>
  !c.can_undo && ["failed", "dismissed", "manual", "resolved", "expired", "undone"].includes(c.status);

/** Status words shown on a change. */
export const CHANGE_LABEL: Record<ChangeStatus, string> = {
  applied: "Done",
  undone: "Undone",
  failed: "Not accepted",
  pending: "Waiting for you",
  approved: "Approved",
  dismissed: "Dismissed",
  expired: "No longer suggested",
  manual: "Step in Google Ads",
  resolved: "Fixed",
};

/** The status words of one change. A video Google is still preparing needs no approval, so it is on its way. */
export const changeLabel = (c: Pick<OptimiserChange, "kind" | "status">): string =>
  c.kind === "google_ad_video" && c.status === "approved" ? "On its way" : (CHANGE_LABEL[c.status] ?? c.status);

/** A change that needs the owner: an approval, or a step only they can do in Google Ads. */
export const needsOwner = (c: OptimiserChange) => c.status === "pending" || c.status === "manual";

/**
 * Merges the campaign's records with the account-wide ones (no campaign), one per change key,
 * newest try first.
 */
export function mergeChanges(campaign: OptimiserChange[], account: OptimiserChange[]): OptimiserChange[] {
  const byKey = new Map<string, OptimiserChange>();
  for (const c of [...campaign, ...account.filter((x) => !x.campaign_id)]) {
    const k = c.group || c.key || c.id;
    const have = byKey.get(k);
    if (!have || latest(c) > latest(have)) byKey.set(k, c);
  }
  return [...byKey.values()].sort((a, b) => latest(b) - latest(a));
}

/** The time of a change's latest try. */
export const latest = (c: OptimiserChange) => new Date(c.last_at ?? c.at).getTime();
