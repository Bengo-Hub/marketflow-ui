import { describe, expect, it } from "vitest";
import { effectiveFallback, effectiveTimeout, timeoutProblem } from "./route-tuning-panel";
import type { RouteTuning } from "@/lib/api/media-routes";

const base: RouteTuning = {
  route: "fal/seedream-v5-lite",
  label: "Poster image (standard)",
  default_timeout_s: 150,
  default_fallback: false,
  timeout_s: "",
  fallback: "",
};

describe("route tuning helpers", () => {
  it("uses the defaults when nothing is saved", () => {
    expect(effectiveTimeout(base)).toBe(150);
    expect(effectiveFallback(base)).toBe(false);
  });

  it("uses saved values over the defaults", () => {
    expect(effectiveTimeout({ ...base, timeout_s: "200" })).toBe(200);
    expect(effectiveFallback({ ...base, fallback: "true" })).toBe(true);
    expect(effectiveFallback({ ...base, default_fallback: true, fallback: "false" })).toBe(false);
  });

  it("accepts whole seconds from 10 to 900 only", () => {
    expect(timeoutProblem("150")).toBe("");
    expect(timeoutProblem("10")).toBe("");
    expect(timeoutProblem("900")).toBe("");
    expect(timeoutProblem("9")).not.toBe("");
    expect(timeoutProblem("901")).not.toBe("");
    expect(timeoutProblem("1.5")).not.toBe("");
    expect(timeoutProblem("soon")).not.toBe("");
  });
});
