import { describe, expect, it } from "vitest";
import { consentProgressText } from "./consent-reconfirm";

describe("consentProgressText", () => {
  it("says nobody was asked before a start", () => {
    expect(consentProgressText({ queued: 0, sent: 0, yes: 0, no: 0, failed: 0, no_channel: 0 })).toBe("Nobody has been asked yet.");
  });
  it("counts answers, waiting, still to send and failures", () => {
    expect(consentProgressText({ queued: 5, sent: 3, yes: 2, no: 1, failed: 1, no_channel: 4 })).toBe(
      "12 asked: 2 said yes, 1 said no, 3 have not answered yet, 5 still to send, 1 could not be sent.",
    );
  });
});
