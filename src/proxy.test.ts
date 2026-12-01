import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "./proxy";
import { clearResolvedHosts } from "@/lib/tenant-domains";
import { APP_URL } from "@/lib/urls";

function req(host: string, path: string) {
  return new NextRequest(`https://${host}${path}`, { headers: { host } });
}

describe("proxy on a business's own domain", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearResolvedHosts();
  });

  it("sends a host auth-api does not vouch for to the app host", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));
    const res = await proxy(req("unverified.example.com", "/p/other-tenant"));
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(`${APP_URL}/p/other-tenant`);
  });

  it("serves the public page at the root of a verified domain and moves app paths away", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ tenant_slug: "acme", service: "marketflow", status: "active" })),
    );
    const home = await proxy(req("shop.example.co.ke", "/"));
    expect(home.headers.get("x-middleware-rewrite")).toContain("/p/acme");

    const dash = await proxy(req("shop.example.co.ke", "/acme/dashboard"));
    expect(dash.status).toBe(307);
    expect(dash.headers.get("location")).toBe(`${APP_URL}/acme/dashboard`);
  });

  it("keeps a redirect on the app host even for a path that looks like another host", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404 }));
    const res = await proxy(req("unverified.example.com", "//evil.example/login"));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).host).toBe(new URL(APP_URL).host);
  });

  it("never trusts an incoming tenant header on the app host", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const r = new NextRequest(`${APP_URL}/p/acme`, { headers: { host: new URL(APP_URL).host, "x-mf-domain-tenant": "evil" } });
    const res = await proxy(r);
    expect(res.headers.get("x-middleware-override-headers") ?? "").not.toContain("x-mf-domain-tenant");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
