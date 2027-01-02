import { describe, expect, it } from "vitest";
import { jobStatusLabel } from "@/lib/api/publishing";
import { canDeleteRecord, chipCount, deleteRecordText, jobActions, rangeWindow, totalCount } from "./calendar-table";

const NOW = Date.parse("2026-12-01T10:00:30Z");

describe("rangeWindow", () => {
  it("asks for the next 30 days soonest first, from an hour back", () => {
    const w = rangeWindow("upcoming", NOW);
    expect(w).toEqual({ from: "2026-12-01T09:00:00.000Z", to: "2026-12-31T10:00:00.000Z", order: "asc" });
  });
  it("asks for the past newest first, within the API's 92 days", () => {
    const w = rangeWindow("past90", NOW);
    expect(w.order).toBe("desc");
    expect((Date.parse(w.to) - Date.parse(w.from)) / 86_400_000).toBeLessThanOrEqual(92);
    expect(rangeWindow("past30", NOW).from).toBe("2026-11-01T10:00:00.000Z");
  });
});

describe("counts", () => {
  it("adds the statuses behind a chip and the total", () => {
    const c = { pending: 2, uploading: 1, processing: 3, published: 5 };
    expect(chipCount(c, ["uploading", "processing"])).toBe(4);
    expect(chipCount(undefined, ["failed"])).toBe(0);
    expect(totalCount(c)).toBe(11);
  });
});

describe("jobActions", () => {
  const future = "2026-12-02T10:00:00Z";
  it("offers edit, move and cancel on a scheduled post", () => {
    expect(jobActions({ status: "pending", planned_at: future }, NOW)).toEqual({ edit: true, move: true, retry: false, cancel: true, remove: true });
  });
  it("cannot move a post whose time has passed", () => {
    expect(jobActions({ status: "pending", planned_at: "2026-11-30T10:00:00Z" }, NOW).move).toBe(false);
  });
  it("offers try again on a failed post and nothing but view/delete on a posted one", () => {
    expect(jobActions({ status: "failed", planned_at: future }, NOW).retry).toBe(true);
    expect(jobActions({ status: "published", planned_at: future }, NOW)).toEqual({ edit: false, move: false, retry: false, cancel: false, remove: true });
  });
  it("lets a post that waits in the TikTok app be cancelled, not one TikTok still works on", () => {
    expect(jobActions({ status: "processing", planned_at: future, waiting_in_tiktok: true }, NOW)).toMatchObject({ cancel: true, retry: false });
    expect(jobActions({ status: "processing", planned_at: future }, NOW).cancel).toBe(false);
    expect(jobStatusLabel({ status: "processing", waiting_in_tiktok: true })).toBe("Press Post in TikTok");
    expect(jobStatusLabel({ status: "pending", preparing: true })).toMatch(/Preparing/);
    expect(jobStatusLabel({ status: "processing" })).toBe("Processing");
  });
  it("never deletes a post mid-upload", () => {
    expect(canDeleteRecord({ status: "uploading" })).toBe(false);
    expect(canDeleteRecord({ status: "processing" })).toBe(false);
    expect(canDeleteRecord({ status: "deleted_on_platform" })).toBe(true);
  });
});

describe("deleteRecordText", () => {
  it("warns that a posted video stays on the platform", () => {
    expect(deleteRecordText(1, true)).toContain("stays there");
    expect(deleteRecordText(3, false)).toMatch(/^These 3 post records/);
  });

  it("says a TikTok video must be deleted in the TikTok app", () => {
    expect(deleteRecordText(1, true, true)).toContain("TikTok does not let any app delete a post");
    expect(deleteRecordText(1, true, false)).not.toContain("TikTok");
    expect(deleteRecordText(1, false, true)).not.toContain("TikTok");
  });
});
