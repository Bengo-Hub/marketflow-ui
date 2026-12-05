import { describe, expect, it } from "vitest";
import { accentsOf, deliveryOptions, isTwoVoice, templateKind, templatesFor, videoLengthSeconds, voicesFor, type AdTemplate, type Voice } from "./video-ads";

describe("video length for the TikTok limit", () => {
  const script = { scenes: [{ id: "a", shot: "b_roll" as const, voiceover: "", caption: "", duration_s: 7.5 }, { id: "b", shot: "end_card" as const, voiceover: "", caption: "", duration_s: 4 }, { id: "c", shot: "b_roll" as const, voiceover: "", caption: "" }] };
  it("prefers the measured length, rounded up", () => {
    expect(videoLengthSeconds(30.2, script)).toBe(31);
  });
  it("falls back to the script's scene lengths", () => {
    expect(videoLengthSeconds(undefined, script)).toBe(12);
    expect(videoLengthSeconds(Number.NaN, script)).toBe(12);
  });
  it("is 0 when nothing is known", () => {
    expect(videoLengthSeconds(undefined)).toBe(0);
  });
});

const tpl = (key: string, kinds: string[]): AdTemplate => ({ key, name: key, when_to_use: "", kinds, two_voice: false });
const list = [tpl("educate", ["template", "presenter"]), tpl("day-in-the-life", ["ugc", "presenter"]), tpl("myth-fact", ["template"])];

describe("ad template picker", () => {
  it("maps the video type and delivery to the library's kind", () => {
    expect(templateKind("template", "ugc")).toBe("ugc");
    expect(templateKind("presenter", "ad")).toBe("presenter");
    expect(templateKind("presenter_premium", "story")).toBe("presenter");
    expect(templateKind("template", "ad")).toBe("template");
  });
  it("offers only the templates that suit the video", () => {
    expect(templatesFor(list, "template", "ad").map((t) => t.key)).toEqual(["educate", "myth-fact"]);
    expect(templatesFor(list, "template", "ugc").map((t) => t.key)).toEqual(["day-in-the-life"]);
    expect(templatesFor(list, "presenter", "ad").map((t) => t.key)).toEqual(["educate", "day-in-the-life"]);
  });
});

describe("two voices", () => {
  const line = (voiceover: string, speaker?: "" | "male" | "female") => ({ id: "s", shot: "b_roll" as const, voiceover, caption: "", speaker });
  it("needs a spoken male and female line", () => {
    expect(isTwoVoice([line("Hi", "female"), line("Hello", "male")])).toBe(true);
    expect(isTwoVoice([line("Hi", "female"), line("Hello", "female")])).toBe(false);
    expect(isTwoVoice([line("Hi", "female"), line("  ", "male")])).toBe(false);
    expect(isTwoVoice([line("Hi"), line("Hello")])).toBe(false);
  });
});

describe("voice choices", () => {
  const voices: Voice[] = [
    { voice_id: "a", name: "Amani", accent: "Kenyan", gender: "female" },
    { voice_id: "b", name: "Baraka", accent: "kenyan", gender: "male" },
    { voice_id: "c", name: "Chidi", accent: "Nigerian", gender: "male" },
    { voice_id: "d", name: "Dee" },
  ];

  it("filters by gender and accent, keeping voices that do not say", () => {
    expect(voicesFor(voices, "male", "").map((v) => v.voice_id)).toEqual(["b", "c", "d"]);
    expect(voicesFor(voices, "", "kenyan").map((v) => v.voice_id)).toEqual(["a", "b"]);
    expect(voicesFor(voices, "", "")).toHaveLength(4);
  });

  it("lists each accent once", () => {
    expect(accentsOf(voices)).toEqual(["Kenyan", "Nigerian"]);
  });

  it("takes the deliveries from the API, else the built-in list", () => {
    expect(deliveryOptions([{ key: "ugc", name: "Casual" }, { key: "opera" as never, name: "Opera" }])).toEqual([{ value: "ugc", label: "Casual" }]);
    expect(deliveryOptions(undefined).length).toBe(5);
  });
});
