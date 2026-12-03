import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const askStream = vi.fn();
const optimize = vi.fn();
vi.mock("@/lib/api/marketing-os", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/api/marketing-os")>();
  return {
    ...real,
    marketingOsApi: { ...real.marketingOsApi, askStream: (...a: unknown[]) => askStream(...a), optimize: (...a: unknown[]) => optimize(...a) },
  };
});

// The poster button opens the Studio with the app router.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({ orgSlug: "acme" }) }));

import { ManagerConsole } from "./manager-console";

// Sprint 21: the console's "Set up my team" button runs the team setup (free the first time,
// even with no credits) and shows the org chart.
describe("ManagerConsole team setup", () => {
  it("sends team_setup and shows the org chart", async () => {
    askStream.mockResolvedValue({
      run_id: "r1",
      result: { route: "team", cost_usd: 0 },
      answer: "Your marketing team is ready.\nVera, Marketing Manager",
      credits_charged: 0,
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ManagerConsole orgSlug="shop" team={[]} draft="" onDraftChange={() => {}} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Set up my team/ }));
    await waitFor(() => expect(screen.getByText(/Your marketing team is ready/)).toBeInTheDocument());
    expect(askStream.mock.calls[0][0]).toMatchObject({ team_setup: true });
    expect(screen.getByText(/^Free\./)).toBeInTheDocument();
  });
});

// Item 29 (owner, 2026-12-03): period and language on the "We understood this as" card can be
// changed; a change rewrites the request and reads it again, so the request and the spec agree.
describe("ManagerConsole period and language", () => {
  it("rewrites the request when the owner picks a period or a language", async () => {
    cleanup(); // the team setup test's console is still mounted (no global cleanup here)
    const spec = (days: number, language: string) => ({
      playbook: "content-posts",
      specialist: "content_writer",
      complexity: "single",
      entities: { offering: "Aloe gel", period_days: days, language },
      optimised_brief: "Posts about Aloe gel",
      confidence: 0.9,
    });
    optimize.mockResolvedValueOnce(spec(7, "en")).mockResolvedValueOnce(spec(14, "en")).mockResolvedValueOnce(spec(14, "mixed"));
    const changes: string[] = [];
    let draft = "Write posts about Aloe gel for this week.";
    const qc = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <ManagerConsole orgSlug="shop" team={[]} draft={draft} onDraftChange={(v) => changes.push((draft = v))} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Check first/ }));
    await waitFor(() => expect(screen.getByText(/Here is what we will do/)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Period"), { target: { value: "14" } });
    await waitFor(() => expect(optimize).toHaveBeenCalledTimes(2));
    expect(changes[0]).toBe("Write posts about Aloe gel for the next 14 days.");
    expect(optimize.mock.calls[1][0]).toBe("Write posts about Aloe gel for the next 14 days.");
    rerender(
      <QueryClientProvider client={qc}>
        <ManagerConsole orgSlug="shop" team={[]} draft={draft} onDraftChange={(v) => changes.push((draft = v))} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("tab", { name: "English + Swahili" }));
    await waitFor(() => expect(optimize).toHaveBeenCalledTimes(3));
    expect(changes[1]).toBe("Write posts about Aloe gel for the next 14 days, in English and Swahili mixed.");
    await waitFor(() => expect(screen.getByRole("tab", { name: "English + Swahili" })).toHaveAttribute("aria-selected", "true"));
  });
});
