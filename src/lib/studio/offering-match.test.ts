import { describe, expect, it } from "vitest";
import type { Offering } from "@/lib/api/creative";
import { adNameFor, audiencesFor, fullOfferingName, matchOffering, searchTerms } from "./offering-match";

const item = (name: string, description = "", id = name): Offering => ({ source: "inventory", source_id: id, type: "SERVICE", name, description });

const techExplorers = item(
  "Tech Explorers: Digital Creativity & Coding (Ages 6-10)",
  "A fun first course in coding, games and digital art for children.",
);
const catalogue: Offering[] = [
  item("Website design", "A business website in two weeks."),
  item("Social media management", "We run your Facebook and Instagram pages."),
  techExplorers,
  item("Point of sale system", "Sell, print receipts and send eTIMS invoices."),
  item("Aloe Vera Gel 1 litre", "Pure aloe drink."),
];

const digitika = {
  text: "A video ad for Digitika Kids & Teens: coding, robotics and safe AI classes, for parents in Nairobi",
  offering: "coding, robotics and safe AI classes",
  audience: "parents of children",
};

describe("matchOffering", () => {
  it("resolves the Digitika program to the kids coding course, never free text", () => {
    const m = matchOffering(digitika, catalogue);
    expect(m.kind).not.toBe("none");
    const first = m.kind === "pick" ? m.offering : m.kind === "ask" ? m.options[0] : null;
    expect(first?.name).toBe(techExplorers.name);
  });

  it("asks which one when two courses are close, best first, at most three", () => {
    const teens = item("Teen Coders: Python & Robotics (Ages 11-16)", "Coding and robots for teenagers.");
    const m = matchOffering(digitika, [...catalogue, teens]);
    expect(m.kind).toBe("ask");
    if (m.kind !== "ask") return;
    expect(m.options.length).toBeLessThanOrEqual(3);
    expect(m.options.map((o) => o.name)).toEqual(expect.arrayContaining([techExplorers.name, teens.name]));
  });

  it("picks an exact name, case and punctuation aside, on either side of a ':'", () => {
    expect(matchOffering({ offering: "tech explorers" }, catalogue)).toEqual({ kind: "pick", offering: techExplorers });
    expect(matchOffering({ offering: "ALOE VERA GEL 1 LITRE!" }, catalogue)).toMatchObject({ kind: "pick", offering: { name: "Aloe Vera Gel 1 litre" } });
  });

  it("never picks on a loose or generic word", () => {
    expect(matchOffering({ offering: "Wedding photography classes", text: "wedding photography classes" }, catalogue).kind).toBe("none");
    expect(matchOffering({ offering: "kids party" }, [item("Website design"), item("Aloe Vera Gel")]).kind).toBe("none");
  });

  it("has nothing to match in an empty catalogue", () => {
    expect(matchOffering(digitika, [])).toEqual({ kind: "none" });
  });
});

describe("fullOfferingName and adNameFor", () => {
  it("puts back the program name the team cut before the ':'", () => {
    expect(fullOfferingName(digitika.text, digitika.offering)).toBe("Digitika Kids & Teens: coding, robotics and safe AI classes");
  });

  it("keeps a name that had no ':'", () => {
    expect(fullOfferingName("an ad for our aloe gel", "aloe gel")).toBe("aloe gel");
  });

  it("names a catalogue item's ad in full and a typed program after its name", () => {
    expect(adNameFor("Digitika Kids & Teens: coding, robotics and safe AI classes", true)).toBe("Digitika Kids & Teens ad");
    expect(adNameFor(techExplorers.name)).toBe("Tech Explorers: Digital Creativity & Coding (Ages 6-10) ad");
  });
});

describe("searchTerms", () => {
  it("searches the catalogue for real words, not filler", () => {
    const t = searchTerms(digitika);
    expect(t).toContain("coding");
    expect(t).not.toContain("classes");
    expect(t.length).toBeLessThanOrEqual(4);
  });
});

describe("audiencesFor", () => {
  const brand = ["SMEs", "Retail shop owners", "Tech professionals", "ERP buyers", "Parents in Kisumu", "Schools"];

  it("offers parents and schools for a kids' course, never SMEs or ERP buyers", () => {
    const fit = audiencesFor(brand, techExplorers);
    expect(fit).toEqual(expect.arrayContaining(["Parents in Kisumu", "Schools"]));
    for (const no of ["SMEs", "Retail shop owners", "Tech professionals", "ERP buyers"]) expect(fit).not.toContain(no);
  });

  it("matches an adult offering on shared words", () => {
    expect(audiencesFor(brand, item("Point of sale system for retail shops"))).toEqual(["Retail shop owners"]);
  });

  it("keeps every audience before an offering is chosen", () => {
    expect(audiencesFor(brand, null)).toEqual(brand);
  });
});
