import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { marketingOsApi, type TeamMember, type TeamRun } from "@/lib/api/marketing-os";
import { TeamWork } from "./team-work";

const members = [{ key: "performance_analyst", name: "Amani" }] as TeamMember[];

const run = (over: Partial<TeamRun>): TeamRun => ({
  id: "1",
  triggered_by: "team:portal",
  status: "completed",
  started_at: "2026-12-29T18:00:00Z",
  ...over,
});

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TeamWork orgSlug="shea" members={members} />
    </QueryClientProvider>,
  );
}

describe("TeamWork", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows who worked on what and from which figures", async () => {
    vi.spyOn(marketingOsApi, "teamRuns").mockResolvedValue({
      data: [
        run({
          trigger_payload: { request: "Why did leads drop?" },
          trace: {
            steps: [
              { member: "performance_analyst", task: "Compare this week with last week", tools: ["get_results", "get_new_thing"] },
              { member: "content_creator", error: "no answer" },
            ],
            plays: ["question.pain"],
            notes: ["AI tell"],
          },
        }),
        run({ id: "2", triggered_by: "team:script", status: "failed", trace: { steps: [], plays: null, notes: null } }),
      ],
      total: 2,
      page: 1,
      limit: 20,
    });
    open();
    expect(await screen.findByText("Why did leads drop?")).toBeInTheDocument();
    expect(screen.getByText("Amani")).toBeInTheDocument();
    expect(screen.getByText("Looked at your live figures, get new thing")).toBeInTheDocument();
    expect(screen.getByText("Did not finish: no answer")).toBeInTheDocument();
    expect(screen.getByText("Follows an idea from your market research.")).toBeInTheDocument();
    expect(screen.getByText("1 remark from the review")).toBeInTheDocument();
    expect(screen.getByText("Video script")).toBeInTheDocument();
    expect(screen.getByText("Not finished")).toBeInTheDocument();
  });

  it("turns the page", async () => {
    const read = vi.spyOn(marketingOsApi, "teamRuns").mockResolvedValue({ data: [run({})], total: 45, page: 1, limit: 20 });
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await waitFor(() => expect(read).toHaveBeenLastCalledWith(2));
  });

  it("says so when there is nothing yet, or it cannot be read", async () => {
    const read = vi.spyOn(marketingOsApi, "teamRuns").mockResolvedValue({ data: [], total: 0, page: 1, limit: 20 });
    open();
    expect(await screen.findByText("Nothing yet")).toBeInTheDocument();
    cleanup();
    read.mockRejectedValue(new Error("x"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the team's work");
  });
});
