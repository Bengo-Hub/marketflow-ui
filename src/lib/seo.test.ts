import { describe, expect, it } from "vitest";
import { isIndexablePath, jsonLdScript, profileSitemapXml, publicBaseUrl, robotsFor, sitemapFor, trailingSlashTarget } from "./seo";
import { APP_URL } from "./urls";

describe("jsonLdScript", () => {
  it("escapes < so a string cannot close the script tag", () => {
    expect(jsonLdScript({ a: "</script><script>x" })).not.toContain("</script>");
    expect(JSON.parse(jsonLdScript({ a: "<b>" }))).toEqual({ a: "<b>" });
  });
});

describe("publicBaseUrl", () => {
  it("uses the business's domain only when the proxy marked the request", () => {
    expect(publicBaseUrl("shop.example.com:443", "acme")).toBe("https://shop.example.com");
    expect(publicBaseUrl("evil.example.com", null)).toBe(APP_URL);
    expect(publicBaseUrl("", "acme")).toBe(APP_URL);
  });
});

describe("isIndexablePath", () => {
  it("allows the home page, public pages and files", () => {
    for (const p of ["/", "/p/acme", "/f/spring-offer/", "/images/a.webp", "/sitemap.xml", "/robots.txt"]) {
      expect(isIndexablePath(p)).toBe(true);
    }
  });
  it("keeps workspace, sign-in and platform pages out", () => {
    for (const p of ["/acme/leads", "/auth/callback", "/platform", "/join", "/p/acme/edit", "/veto/abc"]) {
      expect(isIndexablePath(p)).toBe(false);
    }
  });
});

describe("robots and sitemap", () => {
  it("points each host at its own sitemap", () => {
    expect(robotsFor("https://shop.example.com", true).sitemap).toBe("https://shop.example.com/sitemap.xml");
    expect(robotsFor(APP_URL, false).rules).toEqual([expect.objectContaining({ disallow: expect.arrayContaining(["/api/", "/auth/"]) })]);
    expect(sitemapFor("https://shop.example.com")).toEqual([expect.objectContaining({ url: "https://shop.example.com/" })]);
  });
  it("adds each business page with its own last change", () => {
    const map = sitemapFor(APP_URL, [{ slug: "jane doe", updated_at: "2026-12-01T10:00:00Z" }]);
    expect(map[1]).toEqual(expect.objectContaining({ url: `${APP_URL}/p/jane%20doe/`, lastModified: new Date("2026-12-01T10:00:00Z") }));
  });
  it("adds each published funnel after the profiles", () => {
    const map = sitemapFor(APP_URL, [{ slug: "jane", updated_at: "2026-12-01T10:00:00Z" }], [{ slug: "aloe offer", updated_at: "2026-12-02T10:00:00Z" }]);
    expect(map.map((m) => m.url)).toEqual([`${APP_URL}/`, `${APP_URL}/p/jane/`, `${APP_URL}/f/aloe%20offer`]);
  });
});

describe("a public page's own sitemap", () => {
  it("lists only an address inside the page's folder, as its Search Console property needs", () => {
    const xml = profileSitemapXml(APP_URL, { slug: "a&b", updated_at: "2026-12-01T10:00:00Z" });
    expect(xml).toContain(`<loc>${APP_URL}/p/a%26b/</loc>`);
    expect(xml).toContain("<lastmod>2026-12-01T10:00:00.000Z</lastmod>");
    expect(xml.match(/<loc>/g)).toHaveLength(1);
  });
});

describe("trailingSlashTarget", () => {
  it("serves the home page, plain paths and a public page's folder as they are", () => {
    for (const p of ["/", "/sign-in", "/p/acme", "/p/acme/"]) expect(trailingSlashTarget(p)).toBeNull();
  });
  it("drops the slash elsewhere and never points at another host", () => {
    expect(trailingSlashTarget("/acme/leads/")).toBe("/acme/leads");
    expect(trailingSlashTarget("/f/offer/")).toBe("/f/offer");
    expect(trailingSlashTarget("//evil.example/")).toBe("/evil.example");
  });
});
