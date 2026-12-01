import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearResolvedHosts,
  domainAllows,
  isTenantDomain,
  isTenantDomainPath,
  normaliseHost,
  resolveTenantHost,
  resolvedHostCount,
  tenantRewritePath,
} from "./tenant-domains";

const APP = "marketflow.codevertexafrica.com";

describe("tenant domains", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearResolvedHosts();
  });

  it("tells a tenant's domain from the app's own host", () => {
    expect(normaliseHost("Shop.Example.co.ke:443")).toBe("shop.example.co.ke");
    expect(isTenantDomain("shop.example.co.ke", APP)).toBe(true);
    expect(isTenantDomain("marketflow.codevertexafrica.com:443", APP)).toBe(false);
    expect(isTenantDomain("localhost:3000", APP)).toBe(false);
    expect(isTenantDomain("", APP)).toBe(false);
    // Kubelet probes send the pod IP as the host; those must never be looked up.
    expect(isTenantDomain("192.168.134.239:3000", APP)).toBe(false);
    expect(isTenantDomain("192.168.134.239", APP)).toBe(false);
    expect(isTenantDomain("[::1]:3000", APP)).toBe(false);
    expect(isTenantDomain("fe80::1", APP)).toBe(false);
    expect(isTenantDomain("marketflow-ui", APP)).toBe(false);
    expect(isTenantDomain("marketflow-ui.marketflow.svc.cluster.local", APP)).toBe(false);
  });

  it("serves the public page at the root and leaves other paths alone", () => {
    expect(tenantRewritePath("/", "acme")).toBe("/p/acme");
    expect(tenantRewritePath("/book", "acme")).toBe("/book/acme");
    expect(tenantRewritePath("/testimonial", "acme")).toBe("/t/acme");
    expect(tenantRewritePath("/f/spring-offer", "acme")).toBeNull();
    expect(tenantRewritePath("/s/abc123", "acme")).toBeNull();
    expect(tenantRewritePath("/_next/static/x.js", "acme")).toBeNull();
    expect(tenantRewritePath("/logo.png", "acme")).toBeNull();
  });

  it("serves only public pages on a tenant domain", () => {
    for (const p of ["/", "/p/acme", "/f/spring-offer", "/book", "/book/acme", "/t/acme", "/testimonial", "/s/abc123", "/logo.png", "/_next/static/x.js", "/favicon.ico"]) {
      expect(isTenantDomainPath(p), p).toBe(true);
    }
    for (const p of ["/acme/dashboard", "/platform", "/auth/callback", "/join", "/acme", "/veto/tok", "/p/acme/edit", "/data-deletion"]) {
      expect(isTenantDomainPath(p), p).toBe(false);
    }
  });

  it("keeps a recent answer when auth-api is down, and gives up after the stale window", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(JSON.stringify({ tenant_slug: "acme", service: "marketflow", status: "active" })),
      );
      expect(await resolveTenantHost("shop.example.co.ke", "https://sso.example")).toBe("acme");
      vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("down"));
      vi.advanceTimersByTime(5 * 60_000);
      expect(await resolveTenantHost("shop.example.co.ke", "https://sso.example")).toBe("acme");
      vi.advanceTimersByTime(60 * 60_000);
      expect(await resolveTenantHost("shop.example.co.ke", "https://sso.example")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows only the domain's own tenant on a tenant domain", () => {
    expect(domainAllows(null, "acme")).toBe(true);
    expect(domainAllows("acme", "acme")).toBe(true);
    expect(domainAllows("acme", "other")).toBe(false);
  });

  it("accepts only MarketFlow domains from auth-api, and caches misses", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("host=shop.example.co.ke")) {
        return new Response(JSON.stringify({ tenant_slug: "acme", service: "marketflow", status: "active" }));
      }
      if (url.includes("host=store.example.com")) {
        return new Response(JSON.stringify({ tenant_slug: "acme", service: "ordering", status: "active" }));
      }
      return new Response("{}", { status: 404 });
    });
    expect(await resolveTenantHost("shop.example.co.ke", "https://sso.example/")).toBe("acme");
    expect(await resolveTenantHost("store.example.com", "https://sso.example")).toBeUndefined();
    expect(await resolveTenantHost("unknown.example", "https://sso.example")).toBeUndefined();
    expect(await resolveTenantHost("unknown.example", "https://sso.example")).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("keeps the lookup cache bounded when hosts are made up", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));
    for (let i = 0; i < 2100; i++) {
      await resolveTenantHost(`made-up-${i}.example`, "https://sso.example");
    }
    expect(resolvedHostCount()).toBe(2000);
  });
});
