import { describe, expect, it } from "vitest";
import { chatAllowanceLine, cleanReferralCode, inviteLink, inviteMessage, rewardValue, untilReset, whatsAppShare } from "./referrals";

describe("gift a friend helpers", () => {
  it("keeps only well formed referral codes", () => {
    expect(cleanReferralCode(" CV-AB12CD34 ")).toBe("CV-AB12CD34");
    expect(cleanReferralCode("CV-1a2b3c4d")).toBe("CV-1a2b3c4d");
    expect(cleanReferralCode("AB12CD34")).toBe("");
    expect(cleanReferralCode("CV-AB<script>")).toBe("");
    expect(cleanReferralCode(null)).toBe("");
  });

  it("builds the share link and WhatsApp text", () => {
    expect(inviteLink("CV-AB12CD34", "https://mf.example/")).toBe("https://mf.example/join?ref=CV-AB12CD34");
    const msg = inviteMessage("Shiko Beauty", "https://mf.example/join?ref=CV-1", 5);
    expect(msg).toContain("Shiko Beauty uses MarketFlow");
    expect(msg).toContain("5 free AI credits once you make your first payment");
    expect(whatsAppShare("a b")).toBe("https://wa.me/?text=a%20b");
  });

  it("shows a reward's value in KES and USD", () => {
    expect(rewardValue(5, 12.5)).toEqual({ kes: "KES 63" });
    expect(rewardValue(5, 12.5, 130)).toEqual({ kes: "KES 63", usd: "USD 0.48" });
  });

  it("counts down to the reset", () => {
    const now = new Date("2026-11-12T21:30:00Z");
    expect(untilReset("2026-11-13T00:00:00Z", now)).toBe("in 2 h 30 min");
    expect(untilReset("2026-11-12T21:40:00Z", now)).toBe("in 10 min");
    expect(untilReset("2026-11-12T20:00:00Z", now)).toBe("soon");
  });
});

describe("chat allowance line", () => {
  const now = new Date("2026-12-01T20:00:00Z");
  const base = { turns_used_today: 3, turns_per_credit: 5, resets_at: "2026-12-02T00:00:00Z" };

  it("says chat is unlimited for an unlimited plan or the platform owner", () => {
    expect(chatAllowanceLine({ ...base, free_turns_daily: -1, free_turns_left: -1, unlimited: true }, now)).toBe(
      "Chat is unlimited on your plan. 3 turns today.",
    );
  });

  it("counts free turns left, then explains the credit price", () => {
    expect(chatAllowanceLine({ ...base, free_turns_daily: 10, free_turns_left: 7 }, now)).toBe(
      "7 of 10 free turns left. They reset in 4 h 0 min (03:00 Nairobi time).",
    );
    expect(chatAllowanceLine({ ...base, free_turns_daily: 10, free_turns_left: 0 }, now)).toBe(
      "Today's 10 free turns are used. Chat now costs 1 credit for every 5 turns, until the reset in 4 h 0 min.",
    );
  });

  it("says when the month's free-use budget has stopped the free turns", () => {
    expect(
      chatAllowanceLine({ ...base, free_turns_daily: 0, free_turns_left: 0, free_budget_kes: 375, free_budget_used_kes: 380, free_budget_reached: true }, now),
    ).toBe(
      "This month's free AI turns have used your plan's free share. Chat now costs 1 credit for every 5 turns until the 1st of next month, when the free turns come back.",
    );
  });
});
