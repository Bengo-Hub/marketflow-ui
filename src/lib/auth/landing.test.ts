import { describe, expect, it } from "vitest";
import { landingAfterSignIn, returnsToWorkspace, savedWorkspaceHref, shouldProbeSso } from "./landing";

describe("silent SSO check on the home page", () => {
  const base = {
    referrer: "https://accounts.codevertexafrica.com/dashboard",
    search: "",
    userAgent: "Mozilla/5.0 Chrome/131",
    signedIn: false,
    alreadyTried: false,
    ssoHosts: ["sso.codevertexafrica.com", "accounts.codevertexafrica.com"],
  };
  it("runs for a visitor coming from the accounts or SSO site, or asking with ?sso=1", () => {
    expect(shouldProbeSso(base)).toBe(true);
    expect(shouldProbeSso({ ...base, referrer: "https://sso.codevertexafrica.com/" })).toBe(true);
    expect(shouldProbeSso({ ...base, referrer: "", search: "?sso=1" })).toBe(true);
  });
  it("never runs for crawlers, other referrers, known sessions or a second time", () => {
    expect(shouldProbeSso({ ...base, userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" })).toBe(false);
    expect(shouldProbeSso({ ...base, referrer: "https://www.google.com/" })).toBe(false);
    expect(shouldProbeSso({ ...base, referrer: "" })).toBe(false);
    expect(shouldProbeSso({ ...base, signedIn: true })).toBe(false);
    expect(shouldProbeSso({ ...base, alreadyTried: true })).toBe(false);
  });
});

const saved = (state: unknown) => JSON.stringify({ state, version: 0 });

describe("signed-in visitor on a public page", () => {
  const user = { tenantSlug: "codevertex" };

  it("offers the workspace instead of redirecting", () => {
    expect(savedWorkspaceHref(saved({ user, isAuthenticated: true }))).toBe("/codevertex/dashboard");
    expect(savedWorkspaceHref(saved({ user: { tenantSlug: "a", preferredSlug: "b" }, isAuthenticated: true }))).toBe("/b/dashboard");
  });

  it("shows sign-in for a visitor with no usable session", () => {
    expect(savedWorkspaceHref(null)).toBeNull();
    expect(savedWorkspaceHref("not json")).toBeNull();
    expect(savedWorkspaceHref(saved({ user: null, isAuthenticated: false }))).toBeNull();
    expect(savedWorkspaceHref(saved({ user, isAuthenticated: false }))).toBeNull();
    expect(savedWorkspaceHref(saved({ user: {}, isAuthenticated: true }))).toBeNull();
  });

  it("treats an expired token session with no refresh token as signed out", () => {
    const now = Date.parse("2026-12-01T10:00:00Z");
    const expired = { accessToken: "x", refreshToken: "", expiresAt: "2026-12-01T09:00:00Z" };
    expect(savedWorkspaceHref(saved({ user, isAuthenticated: true, session: expired }), now)).toBeNull();
    const refreshable = { ...expired, refreshToken: "r" };
    expect(savedWorkspaceHref(saved({ user, isAuthenticated: true, session: refreshable }), now)).toBe("/codevertex/dashboard");
  });
});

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
