import { describe, expect, it } from "vitest";
import { FAQS, VERA_ATTRIBUTES, VERA_QUICK_ACTIONS, homeStructuredData, jsonLdScript } from "./content";

describe("home page structured data", () => {
  it("escapes < so a string cannot close the script tag", () => {
    expect(jsonLdScript({ a: "</script><script>x" })).not.toContain("</script>");
    expect(JSON.parse(jsonLdScript({ a: "<b>" }))).toEqual({ a: "<b>" });
  });

  it("lists every visible FAQ, and claims no rating or price", () => {
    const [app, faq] = homeStructuredData();
    expect(faq.mainEntity).toHaveLength(FAQS.length);
    expect(faq.mainEntity![0]).toMatchObject({ "@type": "Question", name: FAQS[0].q });
    const text = JSON.stringify(app);
    expect(text).not.toMatch(/aggregateRating|ratingValue|"price"/);
  });
});

describe("page copy rules", () => {
  it("uses no em dashes or section signs", () => {
    const text = JSON.stringify(FAQS);
    expect(text).not.toMatch(/[—§]/);
  });
});

describe("the page's chat assistant", () => {
  it("is the codevertex tenant's Vera with at most five quick actions the widget accepts", () => {
    expect(VERA_ATTRIBUTES.tenant).toBe("codevertex");
    expect(VERA_QUICK_ACTIONS.length).toBeLessThanOrEqual(5);
    for (const a of VERA_QUICK_ACTIONS) {
      const [label, href] = a.split(">");
      expect(label.length).toBeLessThanOrEqual(60);
      if (href) expect(href).toMatch(/^(https:\/\/|\/)/);
    }
    expect(VERA_ATTRIBUTES.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});
