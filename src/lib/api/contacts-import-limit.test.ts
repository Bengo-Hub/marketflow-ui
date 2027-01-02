import { describe, expect, it } from "vitest";
import { importLimitMessage } from "./contacts";

// Owner, 2026-12-02: an import stops at the plan's contact limit and says how many rows went in.
describe("importLimitMessage", () => {
  it("says how many were imported, the limit and how many were left out", () => {
    const m = importLimitMessage(120, 200, 380);
    expect(m).toContain("Imported 120 new contacts");
    expect(m).toContain("allows 200 contacts");
    expect(m).toContain("380 rows were not imported");
    expect(m).toContain("under Plan and credits");
  });
});
