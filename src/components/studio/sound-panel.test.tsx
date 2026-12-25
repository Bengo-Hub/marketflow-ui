import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({}) }));

const saveScript = vi.fn<(id: string, data: unknown) => Promise<unknown>>();
const voices = vi.fn<() => Promise<unknown>>();
vi.mock("@/lib/api/video-ads", async (orig) => {
  const real = await orig<typeof import("@/lib/api/video-ads")>();
  return { ...real, videoAdsApi: { ...real.videoAdsApi, saveScript: (id: string, data: unknown) => saveScript(id, data), voices: () => voices() } };
});

import { SoundPanel, foleyHint } from "./sound-panel";
import type { CreativeVersion } from "@/lib/api/creative";
import type { VideoAdQuote } from "@/lib/api/video-ads";

const quote = { credits_needed: 40, balance: 100, enough: true, foley_credits: 3, plan: { kind: "presenter", foley_usd: 0.05, scenes: [{ work: "clip" }] } } as unknown as VideoAdQuote;

function show(metadata: Record<string, unknown>, q: VideoAdQuote | undefined = quote) {
  const version = { id: "v1", kind: "video_ad", status: "script_ready", metadata } as unknown as CreativeVersion;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <SoundPanel briefId="br1" version={version} quote={q} showUSD={false} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  saveScript.mockReset();
  voices.mockReset();
});

describe("Sound panel", () => {
  it("plays the shared sounds the library holds and the chosen voice", async () => {
    voices.mockResolvedValue({
      voices: [{ voice_id: "vx", name: "Wanjiru", accent: "kenyan", preview_url: "https://x/voice.mp3" }],
      deliveries: [],
      sound_samples: { transition: "https://x/whoosh.mp3", reveal: "https://x/chime.mp3" },
    });
    show({ voice: "vx" });
    expect(await screen.findByLabelText("Hear the whoosh between scenes")).toBeTruthy();
    expect(screen.getByLabelText("Hear the chime as the end card comes in")).toBeTruthy();
    expect(screen.queryByLabelText("Hear the opening sting")).toBeNull();
    expect(screen.getByLabelText("Sample of Wanjiru")).toBeTruthy();
  });

  it("saves a switch on its own, without the script", async () => {
    voices.mockResolvedValue({ voices: [], deliveries: [] });
    saveScript.mockResolvedValue({ id: "v1" });
    show({});
    const foley = screen.getByRole("tablist", { name: "Sounds from the moving scenes" });
    fireEvent.click(foley.querySelectorAll("button")[1]);
    await waitFor(() => expect(saveScript).toHaveBeenCalledWith("v1", { sound: { foley: "off" } }));
    const transitions = screen.getByRole("tablist", { name: "Transition sounds" });
    fireEvent.click(transitions.querySelectorAll("button")[1]);
    await waitFor(() => expect(saveScript).toHaveBeenCalledWith("v1", { sound: { transition_sounds: "off" } }));
  });

  it("shows the foley switch only for an ad with moving scenes, unless it was switched off", () => {
    voices.mockResolvedValue({ voices: [], deliveries: [] });
    const stills = { ...quote, plan: { kind: "template", scenes: [{ work: "still" }] } } as unknown as VideoAdQuote;
    show({}, stills);
    expect(screen.queryByRole("tablist", { name: "Sounds from the moving scenes" })).toBeNull();
    cleanup();
    show({ foley: "off" }, stills);
    expect(screen.getByRole("tablist", { name: "Sounds from the moving scenes" })).toBeTruthy();
  });

  it("says what foley costs", () => {
    expect(foleyHint("auto", quote, false)).toContain("About 3 credits of the price, charged after the render");
    expect(foleyHint("auto", quote, true)).toContain("About USD 0.05");
    expect(foleyHint("auto", undefined, false)).toContain("Charged after the render for what is made.");
    expect(foleyHint("off", quote, false)).toBe("No sound is made from the moving scenes.");
  });
});
