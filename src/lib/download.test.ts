import { afterEach, expect, it, vi } from "vitest";
import { datedFilename } from "./download";

afterEach(() => vi.useRealTimers());

it("names a file after the day in Nairobi, not in UTC", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T22:30:00Z")); // 01:30 on 1 January in Nairobi
  expect(datedFilename("leads", "csv")).toBe("leads-2027-01-01.csv");
  vi.setSystemTime(new Date("2026-12-31T20:30:00Z"));
  expect(datedFilename("leads", "csv")).toBe("leads-2026-12-31.csv");
});
