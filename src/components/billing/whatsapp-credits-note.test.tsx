import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { CreditSnapshot } from "@/lib/api/billing";

let services: CreditSnapshot[] | undefined;
let canBuy = true;
vi.mock("@/hooks/use-billing", () => ({ useCredits: () => ({ data: services }) }));
vi.mock("./add-credits", () => ({
  AddCreditsButton: ({ children }: { children?: React.ReactNode }) => <button type="button">{children}</button>,
  useAddCredits: () => ({ canBuy }),
}));

import { WhatsAppCreditsNote } from "./whatsapp-credits-note";

const kind = (service: string, left: number, price: number, more: Partial<CreditSnapshot> = {}): CreditSnapshot => ({
  service, label: service, group: "whatsapp", exempt: false, covered: true, bundle_balance: left, quota_balance: 0,
  unlimited: false, overage_pending_kes: 0, overage_cap_kes: 0, unit_price_kes: price, bundles: [], ...more,
});

afterEach(() => {
  cleanup();
  canBuy = true;
});

describe("WhatsAppCreditsNote", () => {
  it("adds the kinds up in KES", () => {
    services = [
      kind("whatsapp_service", 50, 1), kind("whatsapp_authentication", 20, 1), kind("whatsapp_marketing", 7, 4),
      kind("whatsapp_utility", 1, 1), kind("ai_credits", 30, 10, { group: undefined }),
    ];
    render(<WhatsAppCreditsNote />);
    expect(screen.getByRole("status")).toHaveTextContent("You have KES 99 left.");
    expect(screen.getByRole("button", { name: "Add credits" })).toBeInTheDocument();
  });

  it("says nothing goes out on WhatsApp when every kind is used up", () => {
    services = [kind("whatsapp_service", 0, 1), kind("whatsapp_marketing", 0, 4)];
    render(<WhatsAppCreditsNote />);
    expect(screen.getByRole("status")).toHaveTextContent("You have no WhatsApp credits");
    expect(screen.getByRole("button", { name: "Buy WhatsApp credits" })).toBeInTheDocument();
  });

  it("stays away while the balance is unknown and for a business that is never billed", () => {
    for (const s of [undefined, [], [kind("whatsapp_service", 0, 1, { exempt: true })], [kind("whatsapp_service", 0, 1, { unlimited: true })]]) {
      services = s;
      const { container } = render(<WhatsAppCreditsNote />);
      expect(container).toBeEmptyDOMElement();
    }
    services = [kind("whatsapp_service", 0, 1)];
    canBuy = false;
    expect(render(<WhatsAppCreditsNote />).container).toBeEmptyDOMElement();
  });
});
