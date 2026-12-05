import { describe, expect, it } from "vitest";
import type { PostPlan, UploadPostQuote } from "@/lib/api/publishing";
import { creditsWord, uploadDeletedAfterPost, uploadPostCost, uploadPriceNote } from "./upload-post";

const quote = (q: Partial<UploadPostQuote>): UploadPostQuote => ({
  credits_per_platform: 1, included: false, platforms: ["facebook", "instagram"], credits: 2, balance: 5, enough: true,
  upgrade_path: "/settings/billing", ...q,
});
const plan = (q?: UploadPostQuote): PostPlan => ({
  caption: "", ai_generated: false, best_time: false, timezone: "Africa/Nairobi", skipped: [], upload_post: q,
  posts: [
    { connected_account_id: "a", platform: "facebook", display_name: "Page" },
    { connected_account_id: "b", platform: "instagram", display_name: "Insta" },
  ],
});

describe("uploadPostCost", () => {
  it("costs nothing for a made ad or a plan that includes posting", () => {
    expect(uploadPostCost(plan(), ["facebook"])).toEqual({ credits: 0, short: false, line: "" });
    const inc = uploadPostCost(plan(quote({ included: true })), ["facebook", "instagram"]);
    expect(inc.credits).toBe(0);
    expect(inc.short).toBe(false);
    expect(inc.line).toContain("included in your plan");
  });
  it("charges each picked platform once", () => {
    const c = uploadPostCost(plan(quote({})), ["facebook", "instagram", "facebook"]);
    expect(c.credits).toBe(2);
    expect(c.short).toBe(false);
    expect(c.line).toBe("Posting your own upload costs 1 AI credit for each platform: 2 AI credits for this post. You have 5 AI credits.");
  });
  it("leaves out a platform already posted to", () => {
    expect(uploadPostCost(plan(quote({ platforms: ["instagram"] })), ["facebook", "instagram"]).credits).toBe(1);
  });
  it("is short when the known balance does not cover it, never when unknown", () => {
    expect(uploadPostCost(plan(quote({ balance: 1 })), ["facebook", "instagram"]).short).toBe(true);
    expect(uploadPostCost(plan(quote({ balance: -1 })), ["facebook", "instagram"]).short).toBe(false);
  });
});

describe("upload words", () => {
  it("says the price before uploading", () => {
    expect(uploadPriceNote(undefined)).toBe("");
    expect(uploadPriceNote(quote({ included: true }))).toBe("Posting it is included in your plan.");
    expect(uploadPriceNote(quote({ credits_per_platform: 2 }))).toContain("2 AI credits for each platform");
    expect(creditsWord(1)).toBe("1 AI credit");
  });
  it("knows an upload deleted after posting", () => {
    expect(uploadDeletedAfterPost({ metadata: { source: "upload", media_deleted_at: "2026-12-05T09:00:00Z" } })).toBe(true);
    expect(uploadDeletedAfterPost({ metadata: { source: "upload" } })).toBe(false);
    expect(uploadDeletedAfterPost({ metadata: { media_deleted_at: "x" } })).toBe(false);
    expect(uploadDeletedAfterPost({})).toBe(false);
  });
});
