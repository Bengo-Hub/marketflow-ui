import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProposalsPanel, approveHint } from "./proposals-panel";
import { plannerPayload } from "./planner-dialog";
import { apiClient } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function withQuery(ui: React.ReactNode) {
  return <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
}

const pending = {
  id: "p1", agent_id: "a1", agent_name: "Cost watcher", run_id: "r1", tool: "pause_campaign",
  summary: "Pause a campaign", reason: "Cost per lead doubled this week", args: { campaign_id: "c1" },
  status: "pending", created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 3600e3).toISOString(),
};

describe("ProposalsPanel", () => {
  it("shows nothing when no proposal waits", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { proposals: [] } });
    const { container } = render(withQuery(<ProposalsPanel orgSlug="acme" />));
    await waitFor(() => expect(apiClient.get).toHaveBeenCalledWith("/api/v1/agents/proposals?status=pending"));
    expect(container).toBeEmptyDOMElement();
  });

  it("approves a proposal and shows what was done with a link", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { proposals: [pending] } });
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { ...pending, status: "done", result: { message: "The campaign is paused.", open_path: "/campaigns/c1" } },
    });
    render(withQuery(<ProposalsPanel orgSlug="acme" />));
    expect(await screen.findByText("Pause a campaign", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Why: Cost per lead doubled this week")).toBeInTheDocument();
    expect(screen.getByText("Approve pauses the campaign.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/api/v1/agents/proposals/p1/approve"));
    expect(await screen.findByText("The campaign is paused.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/acme/campaigns/c1");
  });

  it("dismisses without approving", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ data: { proposals: [pending] } });
    vi.mocked(apiClient.post).mockResolvedValue({ data: { ...pending, status: "dismissed" } });
    render(withQuery(<ProposalsPanel orgSlug="acme" />));
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/api/v1/agents/proposals/p1/dismiss"));
  });

  it("previews a content calendar's slots and ad ideas", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        proposals: [{
          ...pending, id: "p2", tool: "content_calendar", summary: "Content calendar for the week of 2026-12-07",
          args: { calendar: { items: [{ day: "Monday", platform: "tiktok", hook: "Code at 10?", ad_candidate: true }] } },
        }],
      },
    });
    render(withQuery(<ProposalsPanel orgSlug="acme" />));
    expect(await screen.findByText("Code at 10?")).toBeInTheDocument();
    expect(screen.getByText("Ad idea")).toBeInTheDocument();
  });
});

describe("helpers", () => {
  it("says what Approve does before it is pressed", () => {
    expect(approveHint("generate_script")).toMatch(/AI credits/);
    expect(approveHint("launch_campaign")).toMatch(/Nothing is spent/);
  });

  it("builds the planner settings", () => {
    expect(plannerPayload(1, "08:00", "any", [])).toEqual({ weekday: 1, time: "08:00" });
    expect(plannerPayload(5, "07:30", "a1", ["tiktok"])).toEqual({
      weekday: 5, time: "07:30", handoff_agent_id: "a1", platforms: ["tiktok"],
    });
  });
});
