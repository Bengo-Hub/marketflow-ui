import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Play } from "@/lib/api/marketing-os";

const { setPlay } = vi.hoisted(() => ({ setPlay: vi.fn() }));
vi.mock("@/lib/api/marketing-os", async (original) => {
  const mod = await original<typeof import("@/lib/api/marketing-os")>();
  return { ...mod, marketingOsApi: { ...mod.marketingOsApi, setPlay } };
});

import { PlaysPanel } from "./plays-panel";

const play = (over: Partial<Play>): Play => ({
  id: "question.pain",
  works: "Competitor ads that open with a question to the viewer keep running.",
  proof: "2 ads of 2 competitors, the longest ran 80 days.",
  better: "Open with a question your buyer already asks.",
  hypothesis: "h",
  measure: "m",
  status: "proposed",
  score: 1,
  ...over,
});

function renderPanel(plays: Play[]) {
  const qc = new QueryClient();
  qc.setQueryData(["market-research", "shop"], { competitors: [], suggestions: null, summary: "", quota: null, plays });
  render(
    <QueryClientProvider client={qc}>
      <PlaysPanel plays={plays} orgSlug="shop" />
    </QueryClientProvider>,
  );
  return qc;
}

describe("PlaysPanel", () => {
  beforeEach(() => setPlay.mockReset());
  afterEach(cleanup);

  it("shows what to try, how it did, and keeps closed ones apart", () => {
    renderPanel([
      play({ id: "story.outcome", status: "won", results: "5 leads and messages for KES 40 each. Our other ads pay KES 90.", uses: 1 }),
      play({}),
      play({ id: "fix.slow_service", status: "lost", reason: "It brings fewer leads.", better: "Show how you deliver." }),
    ]);
    expect(screen.getByText("Works for you")).toBeInTheDocument();
    expect(screen.getByText(/KES 40 each/)).toBeInTheDocument();
    expect(screen.getByText("1 video or poster follows it.")).toBeInTheDocument();
    expect(screen.getByText("Did not work or turned off (1)")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Use in a new ad/ })).toHaveLength(2);
  });

  it("turns a play off and keeps the page's list in step", async () => {
    const off = play({ status: "retired", by_owner: true, reason: "You turned it off." });
    setPlay.mockResolvedValue([off]);
    const qc = renderPanel([play({})]);
    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));
    await waitFor(() => expect(setPlay).toHaveBeenCalledWith("question.pain", false));
    await waitFor(() => expect(qc.getQueryData<{ plays: Play[] }>(["market-research", "shop"])?.plays).toEqual([off]));
  });

  it("says why the list is empty", () => {
    renderPanel([]);
    expect(screen.getByText(/fills itself/)).toBeInTheDocument();
  });
});
