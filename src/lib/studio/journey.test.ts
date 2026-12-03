import { describe, expect, it } from "vitest";
import type { CreativeBrief, CreativeVersion } from "@/lib/api/creative";
import { deriveJourney } from "./journey";

let n = 0;
const version = (over: Partial<CreativeVersion>): CreativeVersion => ({
  id: `v${++n}`,
  brief_id: "b",
  version_no: n,
  kind: "video_ad",
  tier: "standard",
  format: "1080x1920",
  status: "script_ready",
  credits: 0,
  created_at: "2026-12-03T10:00:00Z",
  updated_at: "2026-12-03T10:00:00Z",
  ...over,
});
const brief = (versions: CreativeVersion[], photos: string[] = []): Pick<CreativeBrief, "offering" | "metadata" | "edges"> => ({
  offering: { name: "Shea butter", photo_urls: photos },
  edges: { versions },
});
const states = (b: ReturnType<typeof brief>, tab: "poster" | "video" = "video") =>
  deriveJourney(b, tab).steps.map((s) => `${s.key}:${s.state}`).join(" ");

describe("deriveJourney", () => {
  it("starts at Pictures with no photos, at Script once there are some", () => {
    expect(deriveJourney(brief([]), "video").current).toBe("pictures");
    const j = deriveJourney(brief([], ["https://x/a.jpg"]), "video");
    expect(j.current).toBe("script");
    expect(j.next).toContain("Write the script");
    expect(j.steps[4].label).toBe("Video or poster");
  });

  it("follows a video ad from script to post, one current step at a time", () => {
    expect(states(brief([version({ status: "script_ready" })]))).toBe(
      "idea:done pictures:done script:current preview:todo make:todo approve:todo publish:todo",
    );
    const board = { stills: [] };
    expect(deriveJourney(brief([version({ status: "script_ready", metadata: { storyboard: board } })])).current).toBe("preview");
    expect(
      deriveJourney(brief([version({ status: "script_ready", metadata: { storyboard: { ...board, approved_at: "x" } } })])).current,
    ).toBe("make");
    const rendering = deriveJourney(brief([version({ status: "rendering", metadata: { stage: "render" } })]));
    expect(rendering.steps.find((s) => s.key === "make")?.state).toBe("busy");
    expect(deriveJourney(brief([version({ status: "ready", metadata: { stage: "render" } })])).current).toBe("approve");
    const done = deriveJourney(brief([version({ status: "approved", metadata: { stage: "render" } })]));
    expect(done.current).toBe("publish");
    expect(done.steps.filter((s) => s.state === "done")).toHaveLength(6);
    expect(done.next).toContain("Post");
  });

  it("marks only one step as the one to do now", () => {
    for (const status of ["script_ready", "rendering", "ready", "approved", "failed"] as const) {
      const j = deriveJourney(brief([version({ status, metadata: { stage: "render" } })]));
      expect(j.steps.filter((s) => s.state === "current" || s.state === "busy")).toHaveLength(1);
    }
  });

  it("follows a poster: the words and preview are done once it is made", () => {
    const p = version({ kind: "poster", status: "ready", format: "1080x1080" });
    const j = deriveJourney(brief([p]), "poster");
    expect(j.current).toBe("approve");
    expect(j.tab).toBe("poster");
    expect(j.steps[2].label).toBe("Words");
    expect(j.steps[4].label).toBe("Poster");
    expect(deriveJourney(brief([{ ...p, status: "approved" }]), "poster").next).toContain("Facebook and Instagram");
  });

  it("follows the version on the open tab, and the other kind when the tab has none", () => {
    const v = version({ status: "approved", metadata: { stage: "render" } });
    expect(deriveJourney(brief([v]), "poster").tab).toBe("video");
    expect(deriveJourney(brief([v]), "poster").versionId).toBe(v.id);
  });

  it("ignores discarded and replaced versions", () => {
    const old = version({ status: "superseded" });
    expect(deriveJourney(brief([old]), "video").current).toBe("pictures");
  });
});
