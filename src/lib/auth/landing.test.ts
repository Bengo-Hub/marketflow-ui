import { describe, expect, it } from "vitest";
import { landingAfterSignIn, returnsToWorkspace } from "./landing";

describe("after sign-in", () => {
  it("lands on the organisation's dashboard", () => {
    expect(landingAfterSignIn({ tenantSlug: "codevertex" })).toBe("/codevertex/dashboard");
    expect(landingAfterSignIn({ preferredSlug: "hadia", tenantSlug: "codevertex" })).toBe("/hadia/dashboard");
    expect(landingAfterSignIn(null)).toBe("/");
  });

  it("goes back only to workspace pages, never to the landing or public pages", () => {
    for (const p of ["/", "/join", "/p/kura", "/f/abc", "/book/x", "/auth/callback"]) {
      expect(returnsToWorkspace(p)).toBe(false);
    }
    for (const p of ["/codevertex/leads/1", "/codevertex", "/platform/tenants"]) {
      expect(returnsToWorkspace(p)).toBe(true);
    }
  });
});
