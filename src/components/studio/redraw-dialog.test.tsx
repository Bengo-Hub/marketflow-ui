import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({}) }));

const redraw = vi.fn<(id: string) => Promise<unknown>>();
vi.mock("@/lib/api/creative", async (orig) => {
  const real = await orig<typeof import("@/lib/api/creative")>();
  return { ...real, creativeApi: { ...real.creativeApi, redraw: (id: string) => redraw(id) } };
});
const showNewDraft = vi.fn();
vi.mock("@/lib/studio/show-new-draft", () => ({ showNewDraft: () => showNewDraft() }));

import { REDRAW_QUESTION, RedrawDialog, canRedraw } from "./redraw-dialog";

function show(onOpenChange = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <RedrawDialog briefId="br1" versionId="v1" open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
  return onOpenChange;
}

afterEach(() => {
  cleanup();
  redraw.mockReset();
  showNewDraft.mockReset();
});

describe("Redraw with latest", () => {
  it("is offered for posters, failed ones included, to those who may approve", () => {
    expect(canRedraw({ kind: "poster", status: "ready" }, false, true)).toBe(true);
    expect(canRedraw({ kind: "poster", status: "failed" }, false, true)).toBe(true);
    expect(canRedraw({ kind: "poster", status: "approved" }, false, true)).toBe(true);
    expect(canRedraw({ kind: "poster", status: "rendering" }, false, true)).toBe(false);
    expect(canRedraw({ kind: "video_ad", status: "ready" }, false, true)).toBe(false);
    expect(canRedraw({ kind: "poster", status: "ready" }, true, true)).toBe(false);
    expect(canRedraw({ kind: "poster", status: "ready" }, false, false)).toBe(false);
  });

  it("is offered for moving posters, not for uploaded videos", () => {
    expect(canRedraw({ kind: "video", status: "failed" }, false, true)).toBe(true);
    expect(canRedraw({ kind: "video", status: "approved" }, false, true)).toBe(true);
    expect(canRedraw({ kind: "video", status: "ready", metadata: { source: "upload" } }, false, true)).toBe(false);
    expect(canRedraw({ kind: "video", status: "queued" }, false, true)).toBe(false);
  });

  it("asks first, then starts the new poster and scrolls to it", async () => {
    redraw.mockResolvedValue({ id: "v2" });
    const onOpenChange = show();
    expect(screen.getByText(REDRAW_QUESTION)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Redraw" }));
    await waitFor(() => expect(redraw).toHaveBeenCalledWith("v1"));
    await waitFor(() => expect(showNewDraft).toHaveBeenCalled());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows why a posted or scheduled poster is kept", async () => {
    redraw.mockRejectedValue({
      response: { status: 409, data: { error: "This poster is posted or scheduled; use New poster like this to keep it", code: "poster_in_use" } },
    });
    show();
    fireEvent.click(screen.getByRole("button", { name: "Redraw" }));
    expect((await screen.findByRole("alert")).textContent).toBe("This poster is posted or scheduled; use New poster like this to keep it");
    expect(showNewDraft).not.toHaveBeenCalled();
  });
});
