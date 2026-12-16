import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ClipComparePanel } from "./clip-compare-panel";
import { ProviderCard } from "./provider-card";
import { findProvider } from "@/lib/providers/catalog";
import { apiClient } from "@/lib/api/client";
import { priceChange, type ClipTrials } from "@/lib/api/model-compare";

vi.mock("@/lib/api/client", () => ({ apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));

const get = apiClient.get as unknown as ReturnType<typeof vi.fn>;
const post = apiClient.post as unknown as ReturnType<typeof vi.fn>;
const patch = apiClient.patch as unknown as ReturnType<typeof vi.fn>;

const clips: ClipTrials = {
  seconds: 5,
  max_usd: 1,
  candidates: [
    { endpoint: "m/hailuo", route: "fal/hailuo", price_usd: 0.19, per_second: false, cost_usd: 0.19 },
    { endpoint: "m/h3", route: "fal/h3", price_usd: 0.06, per_second: true, cost_usd: 0.3 },
    { endpoint: "m/flash", route: "fal/flash", price_usd: 0.3, per_second: true, cost_usd: 1.5 },
  ],
  trials: [
    {
      id: "t1", scene_url: "https://x/s.jpg", prompt: "steam rises", seconds: 5, status: "done", started_at: "2026-12-16T08:00:00Z", cost_usd: 0.49,
      runs: [
        { endpoint: "m/hailuo", route: "fal/hailuo", status: "done", url: "https://x/a.mp4", cost_usd: 0.19, took_seconds: 60 },
        { endpoint: "m/h3", route: "fal/h3", status: "done", url: "https://x/b.mp4", cost_usd: 0.3, took_seconds: 90 },
      ],
    },
  ],
};
const tier = {
  key: "media.route.video_standard", label: "Video clip (standard)", card: "fal", kind: "fal", default: "m/hailuo", value: "", effective: "m/hailuo",
};
const saved = { main_model: "gpt-5.4-mini", premium_model: "gpt-6.2-sol", "premium_model.previous": "gpt-5.5" };

beforeEach(() => {
  get.mockImplementation(async (url: string) => {
    if (url.includes("/clip-trials")) return { data: clips };
    if (url.includes("/media-routes")) return { data: { routes: [tier] } };
    if (url.includes("/model-prices")) {
      return { data: { prices: {
        "gpt-5.4-mini": { input_usd_per_m: 0.75, output_usd_per_m: 4.5 },
        "gpt-6-luna": { input_usd_per_m: 0.1, output_usd_per_m: 0.5 },
      } } };
    }
    if (url.includes("/settings")) {
      return { data: { data: Object.entries(saved).map(([key, value]) => ({ key, value, is_secret: false, is_encrypted: false })) } };
    }
    throw new Error("unexpected " + url);
  });
  post.mockResolvedValue({ data: {} });
  patch.mockImplementation(async (_u: string, b: { settings: Record<string, string> }) => ({
    data: { routes: [{ ...tier, value: b.settings[tier.key], effective: b.settings[tier.key] }] },
  }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe("priceChange", () => {
  const p = (i: number, o: number) => ({ input_usd_per_m: i, output_usd_per_m: o });
  it("says how the new price compares in plain words", () => {
    expect(priceChange(p(0.75, 4.5), p(0.1, 0.5))).toBe("about 88% cheaper");
    expect(priceChange(p(1, 1), p(1.02, 1))).toBe("about the same price");
    expect(priceChange(p(1, 1), p(1.5, 1.5))).toBe("about 50% dearer");
    expect(priceChange(p(0.1, 0.5), p(2, 10))).toBe("about 20 times the price");
    expect(priceChange(p(0, 0), p(1, 1))).toBe("no longer free");
  });
});

describe("text model comparison", () => {
  const card = () =>
    wrap(<ProviderCard provider={findProvider("ai_llm", "openai")!} existing={{ id: "1", provider_type: "ai_llm", provider_name: "openai", is_active: true }} />);

  it("shows both costs for a picked model and keeps the replaced one for going back", async () => {
    card();
    expect(await screen.findByText(/USD 0\.75 in, 4\.50 out/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Standard model"), { target: { value: "gpt-6-luna" } });
    expect(await screen.findByText(/about 88% cheaper/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].settings).toMatchObject({ main_model: "gpt-6-luna", "main_model.previous": "gpt-5.4-mini", "premium_model.previous": "gpt-5.5" });
  });

  it("puts the previous model back in the field", async () => {
    card();
    fireEvent.click(await screen.findByRole("button", { name: /Go back to gpt-5\.5/ }));
    expect(screen.getByLabelText("Premium model")).toHaveValue("gpt-5.5");
  });
});

describe("ClipComparePanel", () => {
  it("shows the cost before paying and refuses a comparison over the limit", async () => {
    wrap(<ClipComparePanel idPrefix="t" />);
    fireEvent.click(await screen.findByRole("checkbox", { name: /m\/hailuo/ }));
    expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /m\/flash/ }));
    expect(screen.getByRole("button", { name: /Compare for/ })).toBeDisabled();
    expect(screen.getByText(/Over the USD 1\.00 limit/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /m\/flash/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /m\/h3/ }));
    fireEvent.click(screen.getByRole("button", { name: "Compare for USD 0.49" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/v1/admin/providers/clip-trials",
      { scene_url: "https://x/s.jpg", prompt: "steam rises", endpoints: ["m/hailuo", "m/h3"] }));
  });

  it("switches a tier to a compared model and marks the one running", async () => {
    wrap(<ClipComparePanel idPrefix="t" />);
    expect(await screen.findByText(/Runs video clip \(standard\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Use for video clip \(standard\)/ }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/api/v1/admin/providers/media-routes", { settings: { [tier.key]: "m/h3" } }));
  });
});
