import { describe, expect, it } from "vitest";
import { blockRange } from "./time-blocks";

describe("blockRange", () => {
  it("names the day once for a block within one day", () => {
    const r = blockRange({ start_at: new Date(2026, 11, 8, 9, 30).toISOString(), end_at: new Date(2026, 11, 8, 11, 0).toISOString() });
    expect(r.split(" to ")).toHaveLength(2);
    expect(r.indexOf(",")).toBeGreaterThan(0);
    expect(r.split(" to ")[1]).not.toMatch(/8/);
  });

  it("names both days for a block running past midnight", () => {
    const r = blockRange({ start_at: new Date(2026, 11, 8, 20, 0).toISOString(), end_at: new Date(2026, 11, 9, 2, 0).toISOString() });
    expect(r.split(" to ")[1]).toMatch(/9/);
  });
});
