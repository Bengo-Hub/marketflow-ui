import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

type Opts = { onSuccess?: (d: unknown) => void; onError?: (e: unknown) => void };
const launch = vi.fn<(body: Record<string, unknown>, o: Opts) => void>();
// What the quote says about dynamic creative (the plan, the switch and a Meta pixel).
let dynamicAllowed = true;

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "shop" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-access", () => ({ useIsRestricted: () => true, useAdminLocked: () => false }));
vi.mock("@/hooks/use-billing", () => ({ useCredits: () => ({ data: [], isLoading: false }) }));
vi.mock("@bengo-hub/shared-ui-lib/search", () => ({ useDebouncedValue: (v: unknown) => v }));
vi.mock("@/hooks/use-publishing", () => ({
  usePublishAccounts: () => ({ data: [{ id: "pg1", platform: "facebook", display_name: "Shop Page" }] }),
}));
vi.mock("@/hooks/use-ads", () => ({
  useAdAccounts: () => ({ isSuccess: true, data: [{ connected_account_id: "a1", name: "Shop Ads", currency: "KES", active: true }] }),
  useBoostPreset: () => ({
    data: { objective: "traffic", days: 7, budgets: { a1: 60000 }, message: "Fresh bread daily", link: "https://shop.example/offer", privacy_url: "" },
  }),
  useAdQuote: () => ({
    isError: false,
    data: {
      currency: "KES", budget: 60000, days: 7, balance: 0, shortfall: 0, funding: "card", launch_credits: 0, blockers: [],
      account_name: "Shop Ads", ad_account_id: "act_1", dynamic_creative: dynamicAllowed,
    },
  }),
  useBoost: () => ({ data: undefined }),
  useBoostAction: () => ({ mutate: vi.fn(), isPending: false }),
  useLaunchBoost: () => ({ mutate: launch, isPending: false }),
  useBoostOtp: () => ({ mutate: vi.fn(), isPending: false }),
  useBoostReview: () => ({ data: [] }),
  useBoostAudience: () => ({ isLoading: false, data: undefined }),
}));

import { BoostDialog } from "./boost-dialog";

function show(props: { hooks?: string[]; otherVideos?: { assetId: string; label: string }[] } = {}) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BoostDialog open onOpenChange={() => {}} assetId="v1" defaultText="Fresh bread daily" {...props} />
    </QueryClientProvider>,
  );
}

const toggle = () => screen.queryByRole("switch", { name: "Test my hooks and videos" });

beforeEach(() => {
  launch.mockReset();
  dynamicAllowed = true;
});
afterEach(cleanup);

describe("BoostDialog Test my hooks and videos", () => {
  it("offers it on a website ad with two hooks and sends dynamic once on", () => {
    show({ hooks: ["Still buying stale bread?", "Smell that crust?"] });
    expect(screen.getByText(/One ad mixes your hooks and videos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[0][0]).not.toHaveProperty("dynamic");

    fireEvent.click(toggle()!);
    fireEvent.click(screen.getByRole("button", { name: "Confirm and launch" }));
    expect(launch.mock.calls[1][0]).toMatchObject({ objective: "traffic", dynamic: true });
  });

  it("counts a second video as something to test", () => {
    show({ hooks: ["Only one hook"], otherVideos: [{ assetId: "v2", label: "Second video" }] });
    expect(toggle()).toBeNull();
    fireEvent.click(screen.getByLabelText("Second video"));
    expect(toggle()).not.toBeNull();
  });

  it("is hidden with one hook and one video, a repeated hook, off the plan, or off a website ad", () => {
    show({ hooks: ["Only one hook", " only one hook "] });
    expect(toggle()).toBeNull();
    cleanup();

    dynamicAllowed = false;
    show({ hooks: ["A", "B"] });
    expect(toggle()).toBeNull();
    cleanup();

    dynamicAllowed = true;
    show({ hooks: ["A", "B"] });
    expect(toggle()).not.toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Message on WhatsApp" }));
    expect(toggle()).toBeNull();
  });
});
