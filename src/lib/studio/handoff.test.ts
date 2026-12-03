import { describe, expect, it } from "vitest";
import type { AskResponse } from "@/lib/api/marketing-os";
import { handoffMessage, readHandoff, studioHref } from "./handoff";
import { blockedAction } from "./blocked-action";
import { teamHandoff } from "./team-handoff";

describe("studioHref", () => {
  it("opens a brief on the right tab and says where the owner came from", () => {
    expect(studioHref("acme", "b-1", { make: "poster", from: "team" })).toBe("/acme/studio/b-1?make=poster&from=team");
    expect(studioHref("acme", "b-1")).toBe("/acme/studio/b-1");
  });

  it("keeps the server's studio_path and adds the origin", () => {
    expect(studioHref("acme", "/studio/b-1?make=video", { make: "poster", from: "chat" })).toBe("/acme/studio/b-1?make=video&from=chat");
    expect(studioHref("acme", "/studio/b-1", { make: "video", from: "chat" })).toBe("/acme/studio/b-1?make=video&from=chat");
  });
});

describe("readHandoff", () => {
  it("reads a WhatsApp link and ignores anything unknown", () => {
    expect(readHandoff(new URLSearchParams("make=video&from=whatsapp"))).toEqual({ make: "video", from: "whatsapp" });
    expect(readHandoff(new URLSearchParams("make=gif&from=evil"))).toEqual({ make: undefined, from: undefined });
    expect(readHandoff(null)).toEqual({ make: undefined, from: undefined });
  });

  it("tells the owner where they came from", () => {
    expect(handoffMessage("whatsapp")).toContain("Opened in the Studio from WhatsApp");
    expect(handoffMessage("team")).toContain("your marketing team");
  });
});

describe("teamHandoff", () => {
  const res = (result: Partial<AskResponse["result"]>, run_id = "r1") => ({ run_id, result: { route: "done", cost_usd: 0, ...result } as AskResponse["result"] });

  it("finds a video, a poster and posts in a team answer", () => {
    const h = teamHandoff(
      res({
        next_actions: [{ key: "storyboard", label: "Make the storyboard", available: true }],
        steps: [
          { member: "a", playbook: "p", task: "t", contract: "poster_brief", output: { image_prompt: "A jar", headline: "Soft skin" } },
          { member: "b", playbook: "social", task: "t", contract: "social_posts", output: { posts: [{ platform: "facebook", text: "Hi" }] } },
        ],
      }),
    );
    expect(h.videoRunId).toBe("r1");
    expect(h.poster?.prompt).toBe("A jar");
    expect(h.posts).toHaveLength(1);
  });

  it("offers nothing for a question or an unapproved script", () => {
    expect(teamHandoff(res({ route: "clarify" }))).toEqual({ posts: [] });
    expect(teamHandoff(res({ next_actions: [{ key: "render", label: "Render", available: false }] })).videoRunId).toBeUndefined();
  });
});

describe("blockedAction", () => {
  it("says why and links to the fix, never a bare Coming soon", () => {
    for (const key of ["publish", "boost", "produce_media", "render", "buy_credits", "connect", "something_new"]) {
      const b = blockedAction(key, { orgSlug: "acme" });
      expect(b.why.length).toBeGreaterThan(10);
      expect(b.why).not.toMatch(/coming soon/i);
      expect(b.fix?.href).toBeTruthy();
    }
    expect(blockedAction("connect", { orgSlug: "acme" }).fix?.href).toBe("/acme/settings/integrations");
    expect(blockedAction("buy_credits", { orgSlug: "acme" }).fix?.label).toBe("Buy AI credits");
  });
});
