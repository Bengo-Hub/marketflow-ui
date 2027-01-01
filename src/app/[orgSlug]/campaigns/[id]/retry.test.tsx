import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Campaign } from "@/lib/api/campaigns";

const id = "11111111-1111-4111-8111-111111111111";
let campaign: Campaign;
let retryable: boolean | undefined;
const getBoost = vi.fn();
const retry = vi.fn();

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme", id }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Locked for admins only, so "Change goal", which reads the boost too, stays out of these tests.
vi.mock("@/hooks/use-access", () => ({ useIsRestricted: () => false, useAdminLocked: () => true }));
vi.mock("@/hooks/use-billing", () => ({ useCredits: () => ({ data: [] }) }));
vi.mock("@/components/dashboard/charts", () => ({ LeadTrendChart: () => null }));
vi.mock("@/lib/api/campaigns", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/campaigns")>()),
  campaignsApi: {
    get: () => Promise.resolve(campaign),
    metrics: () => Promise.resolve({ series: [], totals: { impressions: 0, clicks: 0, leads: 0, spend: 0, avg_ctr: 0, avg_cpl: 0 } }),
  },
}));
vi.mock("@/lib/api/ads", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/ads")>()),
  adsApi: {
    get: (...a: unknown[]) => getBoost(...a),
    retry: (...a: unknown[]) => retry(...a),
  },
}));

import CampaignDetailPage from "./page";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <CampaignDetailPage />
    </QueryClientProvider>,
  );
}

const failedBoost = (): Campaign => ({
  id, name: "Boost", platform: "meta", status: "failed", connected_account_id: "acc", created_at: "2026-12-07T08:00:00Z",
});

beforeEach(() => {
  campaign = failedBoost();
  retryable = true;
  getBoost.mockReset().mockImplementation(() => Promise.resolve({ id, retryable }));
  retry.mockReset().mockResolvedValue({ id, status: "launching" });
});
afterEach(cleanup);

describe("Try again on a failed boost", () => {
  it("shows the cause, Meta's own words, the steps and the page", async () => {
    campaign = { ...failedBoost(), metadata: { launch: { state: { stage: "failed", error: "meta ad: 200 (code 31)" } } } };
    getBoost.mockResolvedValue({
      id, retryable: true,
      remedy: { code: "FACEBOOK_NEEDS_YOU", title: "Facebook wants to know it is you", text: "It refuses new ads until then.", steps: ["Press Start authentication."], links: [{ label: "Open Ads Manager", url: "https://ads.example/edit" }],
        said: { by: "Meta", step: "making the ad", message: "Somebody may have tried to open your account.", code: 31, subcode: 3858385, trace_id: "AbC", at: "2026-12-30T15:11:29Z" } },
    });
    mount();
    expect(await screen.findByText("Press Start authentication.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Ads Manager" }).getAttribute("href")).toBe("https://ads.example/edit");
    // Owner, 2027-01-01: MarketFlow's explanation alone cannot be checked.
    expect(screen.getByText("Meta's own words")).toBeTruthy();
    expect(screen.getByText("Somebody may have tried to open your account.")).toBeTruthy();
    expect(screen.getByText(/^Error 31 \(3858385\), while making the ad, 30 Dec 2026.*, support id AbC$/)).toBeTruthy();
    // One read answers both the steps and Try again.
    expect(getBoost).toHaveBeenCalledTimes(1);
  });

  it("shows for a boost the API marks retryable and calls the retry route", async () => {
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(retry).toHaveBeenCalledWith(id));
  });

  it("stays hidden when the boost cannot resume, and is never asked for a live campaign", async () => {
    retryable = false;
    mount();
    await waitFor(() => expect(getBoost).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    cleanup();
    getBoost.mockClear();
    campaign = { ...failedBoost(), status: "active" };
    mount();
    await screen.findByText("Boost");
    expect(getBoost).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
