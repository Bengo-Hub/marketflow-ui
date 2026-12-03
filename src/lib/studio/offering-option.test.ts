import { describe, expect, it } from "vitest";
import type { Offering } from "@/lib/api/creative";
import { offeringKey, offeringOption, offeringText } from "./offering-match";

const course = {
  source: "website",
  source_id: "tech-explorers",
  type: "COURSE",
  name: "Tech Explorers: Digital Creativity & Coding (Ages 6-10)",
  price: 8000,
  description: "8 weeks. In-person (Kisumu). Kids aged 6-10 learn to code.",
} as unknown as Offering;

describe("shared offering helpers", () => {
  it("shows a catalogue item the same way in every picker", () => {
    const o = offeringOption(course);
    expect(o.value).toBe("website:tech-explorers");
    expect(o.label).toBe(course.name);
    expect(o.hint).toContain("8,000");
    expect(offeringKey(course)).toBe(o.value);
  });
  it("gives a request the item's name, price and description", () => {
    const t = offeringText(course);
    expect(t.startsWith("Tech Explorers")).toBe(true);
    expect(t).toContain("8,000");
    expect(t).toContain("8 weeks");
  });
});
