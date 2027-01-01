import { describe, expect, it } from "vitest";
import { asksForOther } from "./goals";

describe("asksForOther", () => {
  it("warns when an ad that opens WhatsApp asks for a form", () => {
    for (const text of ["To order, just fill out our quick form.", "Jaza fomu hapa chini", "Use this form to order"]) {
      expect(asksForOther("sales", text)).toMatch(/button opens WhatsApp/);
      expect(asksForOther("whatsapp", text)).toMatch(/button opens WhatsApp/);
      expect(asksForOther("leads", text)).toBeUndefined();
    }
  });

  it("warns when an ad that opens a form sends people to WhatsApp", () => {
    expect(asksForOther("leads", "Write to us on WhatsApp")).toMatch(/button opens a form/);
    expect(asksForOther("leads", "Fill in the form and we call you, or write on WhatsApp")).toBeUndefined();
    expect(asksForOther("sales", "Write to us on WhatsApp")).toBeUndefined();
  });

  it("stays quiet about other words, and about a link that may hold either", () => {
    expect(asksForOther("sales", "Aloe in its purest form, in the form of a gel. Our platform performs.")).toBeUndefined();
    expect(asksForOther("traffic", "Fill out our quick form or write on WhatsApp")).toBeUndefined();
  });
});
