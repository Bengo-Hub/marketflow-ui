import { describe, expect, it } from "vitest";
import { creditCards, type CreditSnapshot } from "./billing";

const snap = (service: string, extra: Partial<CreditSnapshot> = {}): CreditSnapshot => ({
  service, label: service, exempt: false, covered: true, bundle_balance: 0, quota_balance: 0, unlimited: false,
  overage_pending_kes: 0, overage_cap_kes: 0, unit_price_kes: 1, bundles: [], ...extra,
});

describe("creditCards", () => {
  it("puts every WhatsApp category on one card and keeps SMS apart", () => {
    const c = creditCards([
      snap("ai_credits", { bundle_balance: 150, quota_balance: 15 }),
      snap("sms", { available: false }),
      snap("whatsapp_marketing", { group: "whatsapp" }),
      snap("whatsapp_utility", { group: "whatsapp" }),
    ]);
    expect(c.ai?.service).toBe("ai_credits");
    expect(c.whatsapp.map((s) => s.service)).toEqual(["whatsapp_marketing", "whatsapp_utility"]);
    expect(c.sms?.service).toBe("sms");
    expect(c.smsAvailable).toBe(false);
  });

  it("keeps SMS buyable for a server that does not send the flag", () => {
    expect(creditCards([snap("sms")]).smsAvailable).toBe(true);
  });
});
