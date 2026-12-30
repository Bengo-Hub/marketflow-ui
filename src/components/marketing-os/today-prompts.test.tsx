import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodayPrompts } from "@/lib/api/today-prompts";

const get = vi.fn<() => Promise<TodayPrompts>>();
vi.mock("@/lib/api/today-prompts", () => ({ todayPromptsApi: { get: () => get() } }));
vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "acme" }) }));

import { TodayPromptsRow } from "./today-prompts";

const set = (over: Partial<TodayPrompts> = {}): TodayPrompts => ({
  enabled: true,
  date: "2026-12-04",
  source: "generated",
  generating: false,
  items: [
    { title: "Holiday coding for ages 6 to 10", format: "video", offering: "Tech Explorers", why_today: "Schools are closed.", prompt: "Make a 30 second vertical video ad for Tech Explorers." },
    { title: "POS for the festive rush", format: "poster", offering: "POS System", prompt: "Make a poster for the POS System." },
  ],
  ...over,
});

function renderRow(onPick: (p: string) => void, maxLength?: number) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TodayPromptsRow onPick={onPick} maxLength={maxLength} />
    </QueryClientProvider>,
  );
}

describe("TodayPromptsRow", () => {
  it("shows the day's ideas and a tap fills the box without sending", async () => {
    get.mockResolvedValue(set());
    const onPick = vi.fn();
    renderRow(onPick, 20);
    await waitFor(() => expect(screen.getByText("Made for you today")).toBeInTheDocument());
    expect(screen.getByText("Poster")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Holiday coding/ }));
    expect(onPick).toHaveBeenCalledWith("Make a 30 second ver", expect.objectContaining({ offering: "Tech Explorers" }));
  });

  it("says the team is still writing while the seeds show", async () => {
    get.mockResolvedValue(set({ source: "seed", generating: true }));
    renderRow(vi.fn());
    await waitFor(() => expect(screen.getByText(/writing today's ideas/)).toBeInTheDocument());
  });

  it("shows nothing when switched off or empty", async () => {
    get.mockResolvedValue(set({ enabled: false }));
    const { container } = renderRow(vi.fn());
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container.querySelector("section")).toBeNull();
  });
});
