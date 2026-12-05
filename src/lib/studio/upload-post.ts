import type { Platform, PostPlan, UploadPostQuote } from "@/lib/api/publishing";

/** "1 AI credit" or "3 AI credits". */
export function creditsWord(n: number): string {
  return n === 1 ? "1 AI credit" : `${n} AI credits`;
}

export interface UploadPostCost {
  /** Credits this post will spend (0 when the plan includes posting uploads). */
  credits: number;
  /** True when the balance is known and does not cover the post. */
  short: boolean;
  /** One plain line for the Post dialog; empty when there is nothing to say. */
  line: string;
}

/**
 * What posting an owner's upload to the picked platforms costs (owner, 2026-12-05: AI credits for
 * each platform on a plan that does not include posting). A platform the upload was already posted
 * to was paid then and costs nothing again: those are the plan's platforms the quote left out.
 */
export function uploadPostCost(plan: PostPlan | undefined, picked: Platform[]): UploadPostCost {
  const q = plan?.upload_post;
  if (!q) return { credits: 0, short: false, line: "" };
  if (q.included) return { credits: 0, short: false, line: "Posting your own upload is included in your plan." };
  const planned = new Set((plan?.posts ?? []).map((p) => p.platform));
  const paid = new Set([...planned].filter((p) => !q.platforms.includes(p)));
  const chargeable = [...new Set(picked)].filter((p) => !paid.has(p));
  const credits = chargeable.length * q.credits_per_platform;
  const short = q.balance >= 0 && q.balance < credits;
  let line = `Posting your own upload costs ${creditsWord(q.credits_per_platform)} for each platform`;
  line += credits > 0 ? `: ${creditsWord(credits)} for this post.` : ". Pick where to post to see the total.";
  if (q.balance >= 0) line += ` You have ${creditsWord(q.balance)}.`;
  return { credits, short, line };
}

/** True for an owner's upload whose files were deleted once it was posted (metadata.media_deleted_at). */
export function uploadDeletedAfterPost(v: { metadata?: unknown }): boolean {
  const md = v.metadata as Record<string, unknown> | undefined;
  return md?.source === "upload" && typeof md?.media_deleted_at === "string" && md.media_deleted_at !== "";
}

/** The upload form's note on what posting will cost, before anything is sent. */
export function uploadPriceNote(q: UploadPostQuote | undefined): string {
  if (!q) return "";
  if (q.included) return "Posting it is included in your plan.";
  return `Uploading is free. Posting it costs ${creditsWord(q.credits_per_platform)} for each platform you post to, on your current plan.`;
}
