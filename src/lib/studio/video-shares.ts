import type { VideoShare } from "@/lib/api/video-shares";

/** A share code as the source gives it: VS-7KQ4-X9PM (the API also takes it without dashes). */
export function looksLikeShareCode(input: string): boolean {
  const c = input.trim().toUpperCase().replace(/[-\s_]/g, "");
  return /^VS[2-9A-HJ-NP-Z]{8}$/.test(c);
}

/** Who the video belongs to, as the business it is shared with sees it. */
export function sharedByLabel(s: Pick<VideoShare, "source">): string {
  return `Shared by ${s.source || "another business"}`;
}

/** The share's state in plain words, from the caller's side. */
export function shareStatusLabel(s: Pick<VideoShare, "status" | "direction" | "side" | "can_decide">): string {
  switch (s.status) {
    case "pending":
      if (s.can_decide) return s.direction === "offer" ? "Offered to you" : "Waiting for your answer";
      return "Waiting for their answer";
    case "active":
      return "Shared";
    case "open":
      return "Code open";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Withdrawn";
    case "expired":
      return "Not answered in time";
    case "revoked":
      return "Stopped";
    case "ended":
      return "Ended";
    case "closed":
      return "Code closed";
  }
  return s.status;
}

/** The label of the button that stops a share from the caller's side, or null when nothing stops. */
export function revokeLabel(s: Pick<VideoShare, "status" | "can_revoke" | "can_decide">): string | null {
  if (!s.can_revoke) return null;
  switch (s.status) {
    case "active":
      return "Stop sharing";
    case "pending":
      return s.can_decide ? null : "Withdraw";
    case "open":
      return "Close code";
  }
  return null;
}

/** The tone of a share's state badge. */
export function shareTone(status: VideoShare["status"]): "success" | "warning" | "danger" | "neutral" {
  if (status === "active" || status === "open") return "success";
  if (status === "pending") return "warning";
  if (status === "declined" || status === "revoked") return "danger";
  return "neutral";
}

/** Splits a list into what the caller must answer, what waits on the other side, live shares and codes. */
export function groupShares(list: VideoShare[]) {
  return {
    toAnswer: list.filter((s) => s.status === "pending" && s.can_decide),
    waiting: list.filter((s) => s.status === "pending" && !s.can_decide),
    live: list.filter((s) => s.status === "active"),
    codes: list.filter((s) => s.status === "open"),
  };
}

/** The platform setting creative.video_sharing (marketflow-api videoshare.DefaultPolicy). */
export const VIDEO_SHARING_DEFAULT =
  '{"enabled":true,"mode":"similar","pairs":["codevertex>codevertex-demo"],"similar":["retail,ecommerce","restaurant,hospitality"],"max_pending":5,"requests_per_day":10,"share_days":30,"pending_days":14,"code_days":7,"required_feature":""}';

/** Checks a creative.video_sharing value: a JSON object, a known mode and source>target pairs. */
export function validateVideoSharing(v: string): string | null {
  if (!v.trim()) return null;
  let o: unknown;
  try {
    o = JSON.parse(v);
  } catch {
    return "Enter a JSON object.";
  }
  if (!o || typeof o !== "object" || Array.isArray(o)) return "Enter a JSON object.";
  const p = o as Record<string, unknown>;
  if (p.enabled !== undefined && typeof p.enabled !== "boolean") return "enabled is true or false.";
  if (p.mode !== undefined && !["similar", "pairs", "open"].includes(p.mode as string)) return 'mode is "similar", "pairs" or "open".';
  if (p.similar !== undefined && (!Array.isArray(p.similar) || p.similar.some((x) => typeof x !== "string" || !/^\s*\w+(\s*,\s*\w+)+\s*$/.test(x)))) {
    return 'similar is a list of groups of business types like ["retail,ecommerce"].';
  }
  if (p.pairs !== undefined) {
    if (!Array.isArray(p.pairs) || p.pairs.some((x) => typeof x !== "string" || !/^\s*[\w*-]+\s*>\s*[\w*-]+\s*$/.test(x))) {
      return 'pairs is a list like ["codevertex>codevertex-demo"]; * matches any business.';
    }
  }
  for (const k of ["max_pending", "requests_per_day", "share_days", "pending_days", "code_days"]) {
    if (p[k] !== undefined && (typeof p[k] !== "number" || !Number.isInteger(p[k]) || (p[k] as number) < 1)) return `${k} is a whole number of at least 1.`;
  }
  return null;
}

/** "Until 31 Dec 2026" for a share's end, or "" without one. */
export function untilLabel(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `Until ${new Intl.DateTimeFormat("en-KE", { day: "numeric", month: "short", year: "numeric" }).format(d)}`;
}
