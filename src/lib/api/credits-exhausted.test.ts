import { describe, expect, it, vi } from "vitest";
import { aiCreditsOut } from "@/components/billing/buy-credits-badge";
import { apiErrorMessage } from "./errors";
import { CREDITS_EXHAUSTED_TEXT, creditsExhaustedMessage, isCreditsExhausted, onCreditsExhausted, reportCreditsExhausted } from "./credits-exhausted";

const axiosErr = (status: number, data: Record<string, unknown>) => ({ response: { status, data } });

describe("credits exhausted", () => {
  it("reads the code from either API", () => {
    expect(isCreditsExhausted(axiosErr(402, { error: "credits_exhausted", message: "Used up." }))).toBe(true);
    expect(isCreditsExhausted(axiosErr(402, { code: "credits_exhausted", error: "A launch needs 5 AI credits." }))).toBe(true);
  });

  it("leaves plan refusals to their own prompts", () => {
    expect(isCreditsExhausted(axiosErr(402, { code: "usage_limit_exceeded" }))).toBe(false);
    expect(isCreditsExhausted(axiosErr(402, { error: "plan_required" }))).toBe(false);
    expect(isCreditsExhausted(axiosErr(403, { error: "credits_exhausted" }))).toBe(false);
    expect(isCreditsExhausted(new Error("x"))).toBe(false);
  });

  it("shows the server's sentence, never the bare code", () => {
    expect(creditsExhaustedMessage(axiosErr(402, { error: "credits_exhausted", message: "Used up." }))).toBe("Used up.");
    expect(creditsExhaustedMessage(axiosErr(402, { error: "credits_exhausted" }))).toBe(CREDITS_EXHAUSTED_TEXT);
    expect(apiErrorMessage(axiosErr(402, { error: "credits_exhausted", message: "Used up." }), "fallback")).toBe("Used up.");
  });

  it("tells every listener once per report", () => {
    const fn = vi.fn();
    const off = onCreditsExhausted(fn);
    reportCreditsExhausted("Used up.");
    off();
    reportCreditsExhausted("again");
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("Used up.");
  });

  it("knows when the AI credits are out", () => {
    const snap = { service: "ai_credits", label: "", exempt: false, covered: true, bundle_balance: 0, quota_balance: 0, unlimited: false, overage_pending_kes: 0, overage_cap_kes: 0, unit_price_kes: 0, bundles: [] };
    expect(aiCreditsOut(snap)).toBe(true);
    expect(aiCreditsOut({ ...snap, quota_balance: 3 })).toBe(false);
    expect(aiCreditsOut({ ...snap, exempt: true })).toBe(false);
    expect(aiCreditsOut({ ...snap, unlimited: true })).toBe(false);
    expect(aiCreditsOut(undefined)).toBe(false);
  });
});
