import { describe, expect, it } from "vitest";
import { emptyStory, storyDraftFromIdea, storyInput, storyOk, type StoryDraft } from "./story-series-fields";
import { storyLimitOf } from "@/lib/api/studio-extras";
import { partLabel, seriesPartOf } from "./series-board";

const base = { title: "Mama Achieng's shop", offering: { name: "POS System", source: "inventory", source_id: "42" }, audiences: ["Shop owners", "Kiosk owners"], language: "sw" as const };

function filled(): StoryDraft {
  return {
    ...emptyStory(),
    premise: "  A shop owner loses sales every time the internet drops.  ",
    genre: "mystery",
    cast: [
      { name: " Achieng ", role: " the shop owner ", look: " woman in her forties, kitenge apron ", voice: "female" },
      { name: "Otieno", role: "her rival", look: "", voice: "male" },
    ],
    episodes: 5,
    start: "2026-12-10T18:00",
    intervalDays: 2,
    beats: [" The internet drops in the rush ", "", "A rival opens next door", "", "", "extra beyond the episodes"],
    cta: " Book a demo on WhatsApp ",
  };
}

describe("story series payload", () => {
  it("puts every field of the form in the request", () => {
    const body = storyInput(filled(), base);
    expect(body).toEqual({
      title: "Mama Achieng's shop",
      offering: { name: "POS System", source: "inventory", source_id: "42" },
      audiences: ["Shop owners", "Kiosk owners"],
      language: "sw",
      episodes: 5,
      interval_days: 2,
      start_at: new Date("2026-12-10T18:00").toISOString(),
      bible: {
        premise: "A shop owner loses sales every time the internet drops.",
        genre: "mystery",
        cast: [
          { name: "Achieng", role: "the shop owner", look: "woman in her forties, kitenge apron", voice: "female" },
          { name: "Otieno", role: "her rival", voice: "male" },
        ],
      },
      // Trimmed to the episodes, empty lines in the middle kept for the writer, trailing ones dropped.
      beats: ["The internet drops in the rush", "", "A rival opens next door"],
      cta: "Book a demo on WhatsApp",
    });
  });

  it("leaves optional fields out and keeps episodes and days in range", () => {
    const body = storyInput({ ...filled(), beats: ["", " "], cta: " ", episodes: 12, intervalDays: 0, start: "not a date" }, base);
    expect(body.beats).toBeUndefined();
    expect(body.cta).toBeUndefined();
    expect(body.start_at).toBeUndefined();
    expect(body.episodes).toBe(8);
    expect(body.interval_days).toBe(1);
  });

  it("needs a premise and every character named, 1 to 4 of them", () => {
    expect(storyOk(filled())).toBe(true);
    expect(storyOk({ ...filled(), premise: " " })).toBe(false);
    expect(storyOk({ ...filled(), cast: [] })).toBe(false);
    expect(storyOk({ ...filled(), cast: [{ name: " ", role: "", look: "", voice: "female" }] })).toBe(false);
    expect(storyOk(emptyStory())).toBe(false);
  });
});

describe("story idea", () => {
  it("fills the whole form and keeps when the episodes go out", () => {
    const current = { ...emptyStory(), start: "2026-12-20T09:00", intervalDays: 3 };
    const d = storyDraftFromIdea(
      {
        premise: "A bride's skin flares the week of her wedding.",
        genre: "romance",
        cast: [{ name: "Amina", role: "the bride", look: "young woman", voice: "female" }, { name: "", role: "nobody" }, { name: "Baraka", role: "her brother", voice: "male" }],
        episodes: 3,
        beats: ["one", "two", "three", "four"],
        cta: "Order on WhatsApp",
      },
      current,
    );
    expect(d.premise).toBe("A bride's skin flares the week of her wedding.");
    expect(d.genre).toBe("romance");
    expect(d.cast.map((c) => `${c.name}/${c.voice}`)).toEqual(["Amina/female", "Baraka/male"]);
    expect(d.episodes).toBe(3);
    expect(d.beats).toEqual(["one", "two", "three"]);
    expect(d.cta).toBe("Order on WhatsApp");
    expect(d.start).toBe("2026-12-20T09:00");
    expect(d.intervalDays).toBe(3);
    expect(storyOk(d)).toBe(true);
  });

  it("falls back to drama, 4 episodes and one empty character", () => {
    const d = storyDraftFromIdea({ premise: "p", genre: "thriller", cast: [], episodes: 0 }, emptyStory());
    expect(d.genre).toBe("drama");
    expect(d.episodes).toBe(4);
    expect(d.cast).toHaveLength(1);
  });
});

describe("story limit and series board", () => {
  it("reads a 402 story episode limit and nothing else", () => {
    const err = { response: { status: 402, data: { code: "usage_limit_exceeded", error: "limit", metric: "story_episodes_monthly", limit: 8, used: 6, upgrade_path: "/settings/billing" } } };
    expect(storyLimitOf(err)).toEqual({ message: "limit", limit: 8, used: 6, upgradePath: "/settings/billing" });
    expect(storyLimitOf({ response: { status: 402, data: { code: "credits_exhausted" } } })).toBeNull();
    expect(storyLimitOf(new Error("x"))).toBeNull();
  });

  it("names the parts and finds the series on a brief", () => {
    expect(partLabel("story", { index: 2, total: 5 })).toBe("Episode 2");
    expect(partLabel("story", { index: 5, total: 5 })).toBe("The finale");
    expect(partLabel("teaser", { index: 1, total: 4 })).toBe("Clue 1");
    expect(partLabel("teaser", { index: 4, total: 4 })).toBe("The reveal");
    expect(seriesPartOf({ series: { id: "s1", kind: "story" } })).toEqual({ id: "s1", kind: "story" });
    expect(seriesPartOf({ plan: {} })).toBeNull();
    expect(seriesPartOf(undefined)).toBeNull();
  });
});
