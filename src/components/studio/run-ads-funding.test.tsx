import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "shop" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { FundingLine } from "./run-ads-dialog";
import type { PlatformPlan } from "@/lib/api/ads";

afterEach(cleanup);

function plan(funding: PlatformPlan["funding"], platform = "tiktok"): PlatformPlan {
  return { platform, account: { connected_account_id: "a1", external_id: "7123", name: "Shop", currency: "KES" }, funding } as PlatformPlan;
}

describe("FundingLine", () => {
  it("shows TikTok's short balance, what to add and the GlobalPay guide", () => {
    render(
      <FundingLine
        pp={plan({
          can_spend: null,
          status: "low_balance",
          detail: "TikTok shows a balance of KES 100.",
          shortfall: 19900,
          balance: 100,
          link: "https://ads.tiktok.com/pay",
          guide: ["Open M-PESA GlobalPay.", "Enter the card on TikTok."],
        })}
      />,
    );
    expect(screen.getByText("Balance below the budget")).toBeTruthy();
    expect(screen.getByText(/Still to add/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Add balance on TikTok/ }).getAttribute("href")).toBe("https://ads.tiktok.com/pay");
    expect(screen.getByText("Pay from M-Pesa with M-PESA GlobalPay")).toBeTruthy();
    expect(screen.getByText("Enter the card on TikTok.")).toBeTruthy();
  });

  it("keeps the general wording and no guide on other platforms", () => {
    render(<FundingLine pp={plan({ can_spend: true, status: "approved", detail: "Billing is set up.", link: "https://ads.google.com/aw/billing" }, "google")} />);
    expect(screen.getByText("Can spend")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Add money or a payment method/ })).toBeTruthy();
    expect(screen.queryByText(/GlobalPay/)).toBeNull();
  });
});
