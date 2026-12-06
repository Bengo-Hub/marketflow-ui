import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CreditSnapshot } from "@/lib/api/billing";

const who = { isPlatformOwner: false, isSubscriptionExempt: false, ownSlug: "acme" };
const buyCredits = vi.fn();
const confirmCreditPurchase = vi.fn();

const snap = (s: Partial<CreditSnapshot>): CreditSnapshot => ({
  service: "ai_credits", label: "AI credits", exempt: false, covered: true, bundle_balance: 0, quota_balance: 0, unlimited: false,
  overage_pending_kes: 0, overage_cap_kes: 0, unit_price_kes: 0, bundles: [], ...s,
});
const credits: CreditSnapshot[] = [
  snap({ bundles: [{ code: "ai_100", units: 100, price_kes: 500 }] }),
  snap({
    service: "whatsapp_marketing", label: "WhatsApp promotions", name: "Promotions", group: "whatsapp", bundle_balance: 40, unit_price_kes: 4,
    bundles: [{ code: "bundle_100", units: 100, price_kes: 400 }],
  }),
  snap({
    service: "whatsapp_utility", label: "WhatsApp updates", name: "Updates", group: "whatsapp", bundle_balance: 2, unit_price_kes: 1,
    bundles: [{ code: "bundle_100", units: 100, price_kes: 100 }, { code: "bundle_500", units: 500, price_kes: 500 }],
  }),
  snap({ service: "sms", label: "SMS", available: false, bundles: [{ code: "sms_100", units: 100, price_kes: 100 }] }),
];

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn(), warning: vi.fn() } }));
vi.mock("@/hooks/use-subscription", () => ({
  useSubscription: () => ({ isPlatformOwner: who.isPlatformOwner, isSubscriptionExempt: who.isSubscriptionExempt }),
}));
vi.mock("@/store/auth-store", () => ({
  useAuthStore: (sel: (s: unknown) => unknown) => sel({ user: { tenantSlug: who.ownSlug, isPlatformOwner: who.isPlatformOwner, email: "o@acme.test" } }),
}));
vi.mock("@/hooks/use-billing", () => ({
  useCredits: () => ({ data: credits, isLoading: false, isError: false }),
  useCreditHistory: () => ({ data: [], isLoading: false }),
}));
vi.mock("@/lib/api/billing", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/billing")>()),
  billingApi: {
    buyCredits: (...a: unknown[]) => buyCredits(...a),
    confirmCreditPurchase: (...a: unknown[]) => confirmCreditPurchase(...a),
  },
}));
vi.mock("@bengo-hub/shared-ui-lib/payments", () => ({
  TreasuryPaymentModal: ({ paymentIntentId, onPaymentConfirmed }: { paymentIntentId: string; onPaymentConfirmed: () => void }) => (
    <button type="button" onClick={onPaymentConfirmed}>Pay {paymentIntentId}</button>
  ),
}));

import { AddCreditsProvider, canBuyCredits, creditGroupOf } from "./add-credits";
import { BuyCreditsBadge } from "./buy-credits-badge";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  render(
    <QueryClientProvider client={qc}>
      <AddCreditsProvider>
        <BuyCreditsBadge message="Making the video needs AI credits." />
      </AddCreditsProvider>
    </QueryClientProvider>,
  );
  return { invalidate };
}

beforeEach(() => {
  Object.assign(who, { isPlatformOwner: false, isSubscriptionExempt: false, ownSlug: "acme" });
  buyCredits.mockReset();
  confirmCreditPurchase.mockReset();
});
afterEach(cleanup);

describe("canBuyCredits", () => {
  it("never prompts the platform owner on their own account or an exempt business", () => {
    expect(canBuyCredits({ isPlatformOwner: true, ownSlug: "codevertex" }, "codevertex")).toBe(false);
    expect(canBuyCredits({ subscriptionExempt: true, ownSlug: "acme" }, "acme")).toBe(false);
    expect(canBuyCredits({ ownSlug: "acme" }, "acme")).toBe(true);
  });

  it("lets the platform owner viewing another business buy for it", () => {
    expect(canBuyCredits({ isPlatformOwner: true, ownSlug: "codevertex", subscriptionExempt: true }, "acme")).toBe(true);
  });

  it("opens the card a prompt asks for", () => {
    expect(creditGroupOf()).toBe("ai_credits");
    expect(creditGroupOf("whatsapp_utility")).toBe("whatsapp");
    expect(creditGroupOf("sms")).toBe("sms");
  });
});

describe("Add credits flow", () => {
  it("opens the billing cards, pays through Treasury, grants the bundle and reloads the balance", async () => {
    buyCredits.mockResolvedValue({ intent_id: "intent-1", initiate_url: "https://pay.test/initiate", status: "pending", amount: "500", currency: "KES" });
    confirmCreditPurchase.mockResolvedValue("granted");
    const { invalidate } = mount();

    fireEvent.click(screen.getByRole("button", { name: "Buy AI credits" }));
    expect(await screen.findByText("Add credits")).toBeInTheDocument();
    // The same cards as the billing page: WhatsApp categories on one card, SMS greyed when off.
    expect(screen.getByText("Promotions")).toBeInTheDocument();
    expect(screen.getByText("Updates")).toBeInTheDocument();
    expect(screen.getByText("Not available yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Buy 100 SMS/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Buy 100 AI credits for KES 500" }));
    await waitFor(() => expect(buyCredits).toHaveBeenCalledWith("ai_credits", "ai_100", expect.stringContaining("http")));

    fireEvent.click(await screen.findByRole("button", { name: "Pay intent-1" }));
    await waitFor(() => expect(confirmCreditPurchase).toHaveBeenCalledWith("intent-1"));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["billing", "acme"] }));
  });

  it("buys a WhatsApp category's bundle in the dialog through the same Treasury payment", async () => {
    buyCredits.mockResolvedValue({ intent_id: "intent-2", initiate_url: "https://pay.test/initiate", status: "pending", amount: "400", currency: "KES" });
    confirmCreditPurchase.mockResolvedValue("granted");
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Buy AI credits" }));
    await screen.findByText("Add credits");
    // Updates is chosen first; the person switches to promotions, which costs more a message.
    expect(screen.getByRole("button", { name: "Buy 500 Updates messages for KES 500" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Buy messages for"), { target: { value: "whatsapp_marketing" } });
    fireEvent.click(screen.getByRole("button", { name: "Buy 100 Promotions messages for KES 400" }));
    await waitFor(() => expect(buyCredits).toHaveBeenCalledWith("whatsapp_marketing", "bundle_100", expect.stringContaining("http")));
    fireEvent.click(await screen.findByRole("button", { name: "Pay intent-2" }));
    await waitFor(() => expect(confirmCreditPurchase).toHaveBeenCalledWith("intent-2"));
  });

  it("shows no buy prompt to the platform owner on their own account", () => {
    Object.assign(who, { isPlatformOwner: true, ownSlug: "acme" });
    mount();
    expect(screen.queryByText("Making the video needs AI credits.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Buy AI credits" })).toBeNull();
  });

  it("lets the platform owner viewing another business open the dialog for it", async () => {
    Object.assign(who, { isPlatformOwner: true, ownSlug: "codevertex" });
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Buy AI credits" }));
    expect(await screen.findByText("Add credits")).toBeInTheDocument();
  });
});
