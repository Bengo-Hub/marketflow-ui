import { describe, expect, it } from "vitest";
import { pushSummary, sourceLabel, type PresenceRecord } from "./presence";

const rec = (push: PresenceRecord["push"]): PresenceRecord => ({ platform: "facebook", name: "Loaf", checked_at: "", diffs: [], push });

describe("presence", () => {
  it("says where a value comes from", () => {
    expect(sourceLabel("auth-api")).toBe("From your account");
    expect(sourceLabel("resolver")).toBe("Picked by MarketFlow");
  });

  it("sums up a push, a quiet refusal and a failure", () => {
    expect(pushSummary(undefined)).toBeNull();
    expect(pushSummary(rec({ at: "", by: "u", fields: ["about"], confirmed: true }))).toBe("Changed and confirmed: about.");
    expect(pushSummary(rec({ at: "", by: "u", fields: ["about", "hours"], confirmed: false, unconfirmed: ["hours"] }))).toBe(
      "Sent, but hours did not change on the platform.",
    );
    expect(pushSummary(rec({ at: "", by: "u", fields: ["about"], confirmed: false, error: "refused" }))).toContain("did not go through");
  });
});
