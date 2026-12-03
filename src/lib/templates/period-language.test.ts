import { describe, expect, it } from "vitest";
import { adLanguageOf, brandLanguage, languageText, withLanguage, withPeriod } from "./period-language";

describe("withPeriod", () => {
  it("replaces a number of days and keeps the words around it", () => {
    expect(withPeriod("Which of my ads brought customers in the last 7 days?", 30)).toBe("Which of my ads brought customers in the last 30 days?");
    expect(withPeriod("Ads for gel for 2 weeks, budget KES 3,000.", 14)).toBe("Ads for gel for 14 days, budget KES 3,000.");
  });
  it("replaces a named week", () => {
    expect(withPeriod("Write posts about gel for this week.", 14)).toBe("Write posts about gel for the next 14 days.");
  });
  it("adds a period when there is none", () => {
    expect(withPeriod("Write posts about gel.", 7)).toBe("Write posts about gel, for 7 days.");
    expect(withPeriod("Write posts about gel", 7)).toBe("Write posts about gel, for 7 days");
  });
});

describe("withLanguage", () => {
  it("replaces the language asked for, a mix as one phrase", () => {
    expect(withLanguage("Make a poster for gel, in English and Swahili mixed.", "sw")).toBe("Make a poster for gel, in Swahili.");
    expect(withLanguage("Make a poster for gel, in Swahili.", "mix")).toBe("Make a poster for gel, in English and Swahili mixed.");
    expect(withLanguage("Make a poster for gel in English", "en")).toBe("Make a poster for gel in English");
  });
  it("adds the language when the request names none", () => {
    expect(withLanguage("Make a poster for gel.", "mix")).toBe("Make a poster for gel, in English and Swahili mixed.");
  });
});

describe("language codes", () => {
  it("maps the optimiser's mixed to the Studio's mix and defaults to English", () => {
    expect(adLanguageOf("mixed")).toBe("mix");
    expect(adLanguageOf("fr")).toBeNull();
    expect(brandLanguage(undefined)).toBe("en");
    expect(brandLanguage("mix")).toBe("mix");
    expect(languageText("sw")).toBe("Swahili");
  });
});
