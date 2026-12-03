import { describe, expect, it } from "vitest";
import { mergeCaption, posterSeedFromPost, postSeed, readPostSeed, splitNeeds } from "./post-seed";

describe("postSeed", () => {
  it("makes the caption from the hook and the text, with [NEED] notes kept out as questions", () => {
    const seed = postSeed({
      platform: "Facebook",
      hook: "Soft skin all day",
      text: "Our shea butter is made in Kisumu [NEED: price per jar]. Order on WhatsApp.",
      visual: "A jar on a sunny table [NEED: real jar photo]",
    });
    expect(seed).toEqual({
      caption: "Soft skin all day\n\nOur shea butter is made in Kisumu. Order on WhatsApp.",
      visual: "A jar on a sunny table",
      platform: "facebook",
      needs: ["price per jar", "real jar photo"],
    });
    expect(seed?.caption).not.toContain("NEED");
  });

  it("does not repeat a hook the text already starts with, and drops a post with no words", () => {
    expect(postSeed({ hook: "Hello", text: "Hello Kisumu" })?.caption).toBe("Hello Kisumu");
    expect(postSeed({ hook: "[NEED: a hook]", text: "" })).toBeNull();
  });

  it("starts the poster from what the post shows, sized for its platform", () => {
    const seed = postSeed({ platform: "instagram", hook: "Soft skin", text: "x", visual: "A jar" })!;
    expect(posterSeedFromPost(seed, "Soft skin")).toMatchObject({ prompt: "A jar", headline: "Soft skin", format: "1080x1350" });
    const noVisual = postSeed({ text: "Big sale" })!;
    expect(posterSeedFromPost(noVisual, "").prompt).toContain("Big sale");
  });

  it("reads a stored seed back", () => {
    expect(readPostSeed({ post_seed: { caption: "Hi", needs: ["price", 3] } })).toEqual({ caption: "Hi", visual: undefined, platform: undefined, needs: ["price"] });
    expect(readPostSeed({ post_seed: { caption: "" } })).toBeNull();
    expect(readPostSeed(undefined)).toBeNull();
  });
});

describe("splitNeeds and mergeCaption", () => {
  it("splits notes out", () => {
    expect(splitNeeds("Call us [NEED: phone] today")).toEqual({ body: "Call us today", needs: ["phone"] });
  });

  it("adds only the plan's lines the post does not have", () => {
    expect(mergeCaption("Soft skin\n\nOrder now", "Soft skin\nWhatsApp 0700 000 000\nhttps://mf.link/a")).toBe(
      "Soft skin\n\nOrder now\n\nWhatsApp 0700 000 000\nhttps://mf.link/a",
    );
    expect(mergeCaption("Hi", undefined)).toBe("Hi");
  });
});
