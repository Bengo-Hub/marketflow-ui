import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement } from "react";
import type { OptimiserChange, OptimiserLog } from "@/lib/api/optimiser";

const act = vi.fn();
const log = vi.fn();
let account: OptimiserLog;

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme" }), useRouter: () => ({ push: vi.fn() }) }));
const retry = vi.fn();
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/api/optimiser", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/optimiser")>()),
  optimiserApi: {
    log: (p: { campaign_id?: string }) => {
      log(p);
      return Promise.resolve(p.campaign_id ? { changes: [], can_manage: true } : account);
    },
    act: (...a: unknown[]) => act(...a),
    retry: (...a: unknown[]) => retry(...a),
  },
}));

import { toast } from "sonner";
import { OptimiserPanel } from "./optimiser-panel";

const rec = (over: Partial<OptimiserChange>): OptimiserChange =>
  ({ id: "c1", kind: "meta_recommendation", title: "Use automatic placements", status: "pending", at: "2026-12-07T08:00:00Z", ...over }) as OptimiserChange;

function renderPanel(panel: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}>{panel}</QueryClientProvider>);
}

function mount(platform?: "google" | "meta") {
  renderPanel(<OptimiserPanel accountId="acc" campaignId="123" platform={platform} />);
}

afterEach(cleanup);

describe("Try again that takes longer than the page can wait", () => {
  it("says that the work goes on, not that it was refused", async () => {
    account = { can_manage: true, changes: [rec({ id: "c9", title: "Could not add 2 square pictures", status: "failed", error: "No room" })] };
    retry.mockResolvedValue(rec({ id: "c9", status: "failed", error: "No room", working: true }));
    mount("google");
    fireEvent.click(await screen.findByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringContaining("goes on by itself")));
    expect(retry).toHaveBeenCalledWith("c9");
    expect(toast.warning).not.toHaveBeenCalled();
  });
});

describe("Approve that takes longer than the page can wait", () => {
  it("says that the work goes on, not that it is applied", async () => {
    account = { can_manage: true, changes: [rec({ id: "c8", approve_label: "Apply on Meta" })] };
    vi.mocked(toast.info).mockClear();
    vi.mocked(toast.success).mockClear();
    act.mockResolvedValue({ id: "c8", working: true });
    mount("meta");
    fireEvent.click(await screen.findByRole("button", { name: /Apply on Meta/ }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringContaining("goes on by itself")));
    expect(toast.success).not.toHaveBeenCalled();
  });
});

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

  it("shows an icon for a picture that is gone, never a broken image", async () => {
    account = {
      can_manage: true,
      changes: [rec({ id: "p1", kind: "google_assets", title: "Could not add 2 tall pictures", status: "failed", media: [{ url: "https://x/a.jpg" }, { url: "https://x/b.jpg" }] })],
    };
    mount();
    const list = await screen.findByRole("list", { name: "Pictures and videos" });
    fireEvent.error(list.querySelectorAll("img")[1]);
    expect(list.querySelectorAll("img")).toHaveLength(1);
    expect(screen.getByLabelText("Picture no longer available")).toBeTruthy();
  });

  it("keeps Google's labels when no platform is given", async () => {
    account = { can_manage: true, score: { account: [{ d: "2026-12-07", s: 0.9 }] }, changes: [] };
    mount();
    expect(await screen.findByText("Account optimisation score:")).toBeTruthy();
  });
});

describe("OptimiserPanel for YouTube and TikTok", () => {
  it("reads the YouTube audit by platform, offers Undo and no Check now", async () => {
    log.mockClear();
    account = {
      can_manage: true,
      changes: [
        rec({ id: "y1", kind: "youtube_metadata", title: "Description and tags of \"Fees\"", status: "applied", can_undo: true }),
        rec({ id: "y2", kind: "youtube_check", title: "Captions for \"Fees\"", status: "manual", steps: ["Open Subtitles"] }),
      ],
    };
    act.mockResolvedValue(rec({ id: "y1", status: "undone" }));
    renderPanel(<OptimiserPanel accountId="" campaignId="" platform="youtube" />);
    expect(await screen.findByText("Your YouTube videos")).toBeTruthy();
    expect(log).toHaveBeenCalledWith({ platform: "youtube" });
    expect(screen.queryByRole("button", { name: /Check now/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Undo/ }));
    await waitFor(() => expect(act).toHaveBeenCalledWith("y1", "undo"));
  });

  it("shows no YouTube panel when nothing was checked", async () => {
    account = { can_manage: true, changes: [] };
    renderPanel(<OptimiserPanel accountId="" campaignId="" platform="youtube" />);
    await waitFor(() => expect(log).toHaveBeenCalled());
    expect(screen.queryByText("Your YouTube videos")).toBeNull();
  });

  it("lists TikTok steps without a score or Check now", async () => {
    account = { can_manage: true, changes: [rec({ id: "t1", kind: "tiktok_step", title: "Set a spending limit", status: "manual", steps: ["Open"] })] };
    renderPanel(<OptimiserPanel accountId="acc" campaignId="123" platform="tiktok" />);
    expect(await screen.findByText("Set a spending limit")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Check now/ })).toBeNull();
    expect(screen.queryByText(/score:/)).toBeNull();
  });
});
