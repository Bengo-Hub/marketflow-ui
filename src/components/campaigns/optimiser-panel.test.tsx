import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { OptimiserChange, OptimiserLog } from "@/lib/api/optimiser";

const act = vi.fn();
let account: OptimiserLog;

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme" }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/api/optimiser", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/optimiser")>()),
  optimiserApi: {
    log: (p: { campaign_id?: string }) => Promise.resolve(p.campaign_id ? { changes: [], can_manage: true } : account),
    act: (...a: unknown[]) => act(...a),
  },
}));

import { OptimiserPanel } from "./optimiser-panel";

const rec = (over: Partial<OptimiserChange>): OptimiserChange =>
  ({ id: "c1", kind: "meta_recommendation", title: "Use automatic placements", status: "pending", at: "2026-12-07T08:00:00Z", ...over }) as OptimiserChange;

function mount(platform?: "google" | "meta") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <OptimiserPanel accountId="acc" campaignId="123" platform={platform} />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("OptimiserPanel for Meta", () => {
  it("shows Meta's opportunity score, the Apply button and the spend mark", async () => {
    account = {
      can_manage: true,
      score: { account: [{ d: "2026-12-07", s: 0.72 }] },
      changes: [
        rec({ approve_label: "Apply on Meta" }),
        rec({ id: "c2", title: "Scale a campaign that works", changes_spend: true, approve_label: "Apply on Meta" }),
        rec({ id: "c3", kind: "meta_ad_ranking", title: "Quality ranking below average", status: "manual", steps: ["Open the ad"] }),
      ],
    };
    act.mockResolvedValue(rec({ status: "applied" }));
    mount("meta");
    expect(await screen.findByText("Meta opportunity score:")).toBeTruthy();
    expect(screen.getByText("72.0%")).toBeTruthy();
    expect(screen.queryByText(/campaign's optimisation score/)).toBeNull();
    expect(screen.getByText("Changes spend")).toBeTruthy();
    expect(screen.getByText("Quality ranking below average")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Apply on Meta" })[0]);
    await waitFor(() => expect(act).toHaveBeenCalledWith("c1", "approve"));
  });

  it("keeps Google's labels when no platform is given", async () => {
    account = { can_manage: true, score: { account: [{ d: "2026-12-07", s: 0.9 }] }, changes: [] };
    mount();
    expect(await screen.findByText("Account optimisation score:")).toBeTruthy();
  });
});
