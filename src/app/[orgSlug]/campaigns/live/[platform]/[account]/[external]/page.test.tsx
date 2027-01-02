import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AdCampaignRow } from "@/lib/api/ad-campaigns";

const record = "11111111-1111-4111-8111-111111111111";
let row: AdCampaignRow;
const getBoost = vi.fn();
const retry = vi.fn();

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme", platform: "meta", account: "acc", external: "120" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/hooks/use-access", () => ({ useIsRestricted: () => false, useAdminLocked: () => false }));
vi.mock("@/components/campaigns/optimiser-panel", () => ({ OptimiserPanel: () => null }));
vi.mock("@/components/campaigns/budget-card", () => ({ BudgetCard: () => null }));
vi.mock("@/lib/api/ad-campaigns", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/ad-campaigns")>()),
  adCampaignsApi: { get: () => Promise.resolve({ row, days: [], source: { platform: "meta", account_id: "acc", account_name: "Shop", read_at: "" } }) },
}));
vi.mock("@/lib/api/ads", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/ads")>()),
  adsApi: { get: (...a: unknown[]) => getBoost(...a), retry: (...a: unknown[]) => retry(...a) },
}));

import LiveCampaignPage from "./page";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <LiveCampaignPage />
    </QueryClientProvider>,
  );
}

const base: AdCampaignRow = {
  key: "meta:acc:120", platform: "meta", account_id: "acc", external_id: "120", campaign_id: record, made_in_marketflow: true,
  name: "Toothgel", status: "failed", impressions: 0, clicks: 0, conversions: 0, spend: 0, leads: 0, can_toggle: true,
};

beforeEach(() => {
  getBoost.mockReset().mockResolvedValue({ id: record, retryable: true });
  retry.mockReset().mockResolvedValue({ id: record, status: "launching" });
});
afterEach(cleanup);

// Owner, 2026-12-28: "why is the campaign paused??" The launch had failed, and the page offered Resume.
describe("a campaign whose launch is not finished", () => {
  it("offers Try again and the reason, never Resume, when the launch failed", async () => {
    row = {
      ...base,
      fixes: [{ code: "LAUNCH_FAILED", severity: "blocking", title: "This ad never started", fix: "Press Try again. What went wrong: no id" }],
    };
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(retry).toHaveBeenCalledWith(record));
    expect(screen.getByText(/What went wrong: no id/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
    expect(screen.getByRole("button", { name: "End campaign" })).toBeTruthy();
  });

  // Owner, 2026-12-30: "for each error provide a solution with link to the page and steps".
  it("shows the steps and a button to each page of the solution", async () => {
    row = {
      ...base,
      fixes: [
        {
          code: "FACEBOOK_NEEDS_YOU", severity: "blocking", title: "This ad never started. Facebook wants to know it is you", fix: "It refuses new ads until then.",
          steps: ["Open Ads Manager on a computer.", "Press Start authentication."],
          links: [{ label: "Open Ads Manager", url: "https://ads.example/edit", step: 1 }, { label: "Open Connected accounts", page: "settings/integrations" }],
        },
      ],
    };
    mount();
    expect((await screen.findAllByRole("listitem")).map((li) => li.textContent)).toContain("Press Start authentication.");
    expect(screen.getByText("Why it is not running, and what to do")).toBeTruthy();
    const out = screen.getByRole("link", { name: "Open Ads Manager" });
    // The button stands under the step it is for, one of no step below them all.
    expect(out.closest("li")?.textContent).toContain("Open Ads Manager on a computer.");
    expect(screen.getByRole("link", { name: "Open Connected accounts" }).closest("ol")).toBeNull();
    expect(out).toHaveAttribute("href", "https://ads.example/edit");
    expect(out).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("link", { name: "Open Connected accounts" }).getAttribute("href")).toMatch(/^\/[^/]+\/settings\/integrations$/);
  });

  it("offers neither while MarketFlow is setting it up, only another goal", async () => {
    getBoost.mockResolvedValue({ id: record, retryable: true, goal: "sales" });
    row = { ...base, status: "in_review", status_codes: ["LAUNCH_RUNNING"] };
    mount();
    expect(await screen.findByRole("button", { name: "Change goal" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Resume" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(getBoost).toHaveBeenCalledTimes(1);
  });

  // Owner, 2027-01-01: a running ad read "Why it is not running fully", and its chats only "Results".
  it("says that a running ad runs, and what its results are", async () => {
    row = {
      ...base, status: "active", objective: "WhatsApp chats", results_are: "WhatsApp chats", conversions: 9,
      fixes: [{ code: "LAUNCH_STARTED", severity: "info", title: "Just switched on", fix: "There is nothing to press." }],
    };
    mount();
    expect(await screen.findByText("It is running")).toBeTruthy();
    expect(screen.queryByText("Results")).toBeNull();
    expect(screen.getAllByText("WhatsApp chats")).toHaveLength(2); // the goal and the figure
    expect(screen.getByText(/in the WhatsApp of the number your Page uses/)).toBeTruthy();
    cleanup();
    row = { ...row, leads: 2, fixes: [{ code: "ACCOUNT_LIMIT_ENDS_IT", severity: "limiting", title: "Meta will stop this ad early", fix: "KES 431 left." }] };
    mount();
    expect(await screen.findByText("It is running, but this holds it back")).toBeTruthy();
    expect(screen.queryByText(/in the WhatsApp of the number your Page uses/)).toBeNull();
  });

  it("keeps Resume for one that ran and was paused", async () => {
    row = { ...base, status: "paused" };
    mount();
    expect(await screen.findByRole("button", { name: "Resume" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
