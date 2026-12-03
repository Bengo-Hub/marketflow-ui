import { describe, expect, it } from "vitest";
import { inheritedLabel, showsDefault } from "./brand-inherited";

describe("brand inherited fields", () => {
  it("labels Forever brief fields and MarketFlow's Kenyan defaults apart", () => {
    expect(inheritedLabel("positioning")).toBe("Forever default");
    expect(inheritedLabel("objections")).toBe("Forever default");
    expect(inheritedLabel("ad_language")).toBe("MarketFlow default");
    expect(inheritedLabel("actor_name_style")).toBe("MarketFlow default");
  });

  it("shows a default until the owner customises it", () => {
    const none = new Set<string>();
    expect(showsDefault(["positioning", "voice"], none, "positioning")).toBe(true);
    expect(showsDefault(["positioning"], new Set(["positioning"]), "positioning")).toBe(false);
    expect(showsDefault(["positioning"], none, "voice")).toBe(false);
    expect(showsDefault(undefined, none, "positioning")).toBe(false);
  });
});
