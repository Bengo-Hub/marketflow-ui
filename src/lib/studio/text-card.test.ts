import { describe, expect, it } from "vitest";
import { textCardWords } from "./text-card";

const posterSeed = { poster_seed: { prompt: "A jar on linen", headline: "Soft skin all day", subline: "Made in Kisumu", cta: "Order on WhatsApp", sizes: ["1080x1350"] } };

describe("Make a text card", () => {
  it("shows on a team post with no picture and lets the server read the caption", () => {
    expect(textCardWords({ metadata: { post_seed: { caption: "New stock is in!" } } }, [])).toEqual({});
  });

  it("shows on a team poster brief with its words", () => {
    expect(textCardWords({ metadata: posterSeed }, [])).toEqual({ headline: "Soft skin all day", subline: "Made in Kisumu", cta: "Order on WhatsApp" });
  });

  it("takes a failed poster's words when there is no seed", () => {
    const failed = { status: "failed" as const, version_no: 2, copy: { headline: "Fresh bread daily", cta: "Call us" } };
    const older = { status: "failed" as const, version_no: 1, copy: { headline: "Old words" } };
    expect(textCardWords({ metadata: {} }, [older, failed])).toEqual({ headline: "Fresh bread daily", subline: "", cta: "Call us" });
  });

  it("hides once a picture is made, being made or waiting, and on a brief with no words", () => {
    expect(textCardWords({ metadata: posterSeed }, [{ status: "ready", version_no: 1, copy: {} }])).toBeNull();
    expect(textCardWords({ metadata: posterSeed }, [{ status: "queued", version_no: 1, copy: {} }])).toBeNull();
    expect(textCardWords({ metadata: {} }, [])).toBeNull();
  });
});
