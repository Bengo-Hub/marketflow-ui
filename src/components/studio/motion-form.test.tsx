import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({}) }));
vi.mock("@/components/billing/buy-credits-badge", () => ({ BuyCreditsBadge: () => null, useAiCreditsOut: () => ({ out: false }) }));

const motion = vi.fn<(id: string, data: unknown) => Promise<unknown>>();
const motionIdea = vi.fn<(id: string) => Promise<unknown>>();
vi.mock("@/lib/api/creative", async (orig) => {
  const real = await orig<typeof import("@/lib/api/creative")>();
  return {
    ...real,
    creativeApi: { ...real.creativeApi, motion: (id: string, data: unknown) => motion(id, data), motionIdea: (id: string) => motionIdea(id) },
  };
});

import type { CreativeVersion } from "@/lib/api/creative";
import { MotionForm } from "./motion-form";

function show(onDone = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <MotionForm briefId="b1" version={{ id: "v1", version_no: 1 } as unknown as CreativeVersion} onDone={onDone} />
    </QueryClientProvider>,
  );
  return onDone;
}
const box = () => screen.getByLabelText("Movement") as HTMLTextAreaElement;
const make = () => fireEvent.click(screen.getByRole("button", { name: "Make motion poster" }));

afterEach(() => {
  cleanup();
  motion.mockReset();
  motionIdea.mockReset();
});

describe("Make it move", () => {
  it("starts with the movement written for the poster and makes a clip of the offered length", async () => {
    motionIdea.mockResolvedValue({ prompt: "The aloe leaves on the left sway gently.", seconds: 10, keeps_words: true });
    motion.mockResolvedValue({ id: "v2" });
    const onDone = show();
    await waitFor(() => expect(box().value).toBe("The aloe leaves on the left sway gently."));
    expect(screen.getByText(/stay as printed/)).toBeTruthy();
    make();
    await waitFor(() => expect(motion).toHaveBeenCalledWith("v1", { prompt: "The aloe leaves on the left sway gently.", seconds: 10, tier: "standard" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("keeps what the user typed when the suggestion arrives later", async () => {
    let answer: (v: unknown) => void = () => undefined;
    motionIdea.mockReturnValue(new Promise((r) => (answer = r)));
    motion.mockResolvedValue({ id: "v2" });
    show();
    fireEvent.change(box(), { target: { value: "Steam rises from the cup." } });
    answer({ prompt: "Something else.", seconds: 5, keeps_words: false });
    await screen.findByText("Written for this poster. Change anything you like.");
    expect(box().value).toBe("Steam rises from the cup.");
    fireEvent.change(box(), { target: { value: "" } });
    make();
    await waitFor(() => expect(motion).toHaveBeenCalledWith("v1", { prompt: undefined, seconds: 5, tier: "standard" }));
  });

  it("leaves the box usable when the poster cannot be read, and tries again on request", async () => {
    motionIdea.mockRejectedValueOnce(new Error("503")).mockResolvedValueOnce({ prompt: "Slow push in.", seconds: 5, keeps_words: false });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Suggest a movement" }));
    await waitFor(() => expect(box().value).toBe("Slow push in."));
  });
});
