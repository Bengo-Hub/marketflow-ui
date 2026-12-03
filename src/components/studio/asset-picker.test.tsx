import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const makePoster = vi.fn<(body: Record<string, unknown>, o?: unknown) => void>();

vi.mock("next/navigation", () => ({ useParams: () => ({ orgSlug: "shop" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/media/brand-images-panel", () => ({ BrandImagesPanel: () => null }));
vi.mock("@/components/billing/buy-credits-badge", () => ({ BuyCreditsBadge: () => null }));
vi.mock("@/hooks/use-creative", () => ({
  useCreativeQuote: () => ({ isLoading: false, isError: false, data: { enough: true, credits_each: 2, balance: 50 } }),
  useMakePoster: () => ({ mutate: makePoster, isPending: false }),
}));
vi.mock("@/lib/api/asset-candidates", async (orig) => {
  const real = await orig<typeof import("@/lib/api/asset-candidates")>();
  return {
    ...real,
    assetCandidatesApi: {
      list: vi.fn(async () => ({
        candidates: [
          { url: "https://inv.example.com/soap.jpg", source: "offering", preselected: true },
          { url: "https://media.example.com/k1?sig=a", source: "brand", brand_image_id: "b1", preselected: true },
          { url: "https://shop.example.com/team.jpg", source: "website", preselected: false },
        ],
        max: 24,
        preselect: 2,
        limits: { video_photos: 8, video_clips: 4, poster_photos: 4 },
        notes: [],
        can_find_more: true,
        not_gathered: [],
      })),
      findMore: vi.fn(),
    },
  };
});

import { PosterForm } from "./poster-form";
import type { CreativeBrief } from "@/lib/api/creative";

const brief = { id: "br1", tenant_id: "t1", title: "Soap", objective: "sales", language: "en", offering: { name: "Aloe soap" }, metadata: {} } as unknown as CreativeBrief;

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PosterForm brief={brief} base={null} onStarted={() => {}} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  makePoster.mockReset();
});

describe("AssetPicker in the poster form", () => {
  it("ticks the gathered best pictures and sends them as photo_urls with no picture step", async () => {
    show();
    await waitFor(() => expect(screen.getByText("2 of 4 chosen")).toBeTruthy());
    const tiles = screen.getAllByRole("button", { pressed: true });
    expect(tiles).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Make poster" }));
    expect(makePoster).toHaveBeenCalledTimes(1);
    expect(makePoster.mock.calls[0][0].photo_urls).toEqual(["https://inv.example.com/soap.jpg", "https://media.example.com/k1?sig=a"]);
  });

  it("adds and removes pictures by tapping, keeping the list order", async () => {
    show();
    await waitFor(() => expect(screen.getByText("2 of 4 chosen")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Use this picture/ }));
    fireEvent.click(screen.getByRole("button", { name: /Don't use this picture \(Product photo\)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Make poster" }));
    expect(makePoster.mock.calls[0][0].photo_urls).toEqual(["https://media.example.com/k1?sig=a", "https://shop.example.com/team.jpg"]);
  });
});
