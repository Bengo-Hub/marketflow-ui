import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AssetCandidates } from "@/lib/api/asset-candidates";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/media/brand-images-panel", () => ({ BrandImagesPanel: () => null }));

const list = vi.fn<(id: string) => Promise<AssetCandidates>>();
const generate = vi.fn<(id: string, body: { for: string; count: number }) => Promise<AssetCandidates>>();

vi.mock("@/lib/api/asset-candidates", async (orig) => {
  const real = await orig<typeof import("@/lib/api/asset-candidates")>();
  return { ...real, assetCandidatesApi: { list: (id: string) => list(id), findMore: vi.fn(), generate: (id: string, b: { for: string; count: number }) => generate(id, b) } };
});

import { AssetPicker, jobSummary, useAssetPicker } from "./asset-picker";
import { aiPicturesNeeded } from "@/lib/api/asset-candidates";

const base: AssetCandidates = {
  candidates: [
    { url: "https://shop.example.com/road.jpg", source: "website", preselected: false, fits: false },
    { url: "https://shop.example.com/crew.jpg", source: "website", preselected: false, fits: false },
  ],
  max: 24,
  preselect: 4,
  limits: { video_photos: 8, video_clips: 4, poster_photos: 4 },
  notes: ["None of these pictures clearly shows Kids coding. Tick the ones that fit, make some with AI, or upload photos from your phone."],
  can_find_more: true,
  not_gathered: [],
  can_make_with_ai: true,
  ai_need: { poster: 4, video: 8 },
};

function Picker({ kind = "poster" as const }: { kind?: "poster" | "video" }) {
  const state = useAssetPicker("br1", 4);
  return <AssetPicker briefId="br1" state={state} kind={kind} />;
}

function show() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Picker />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  list.mockReset();
  generate.mockReset();
  window.localStorage.clear();
});

describe("Make pictures with AI", () => {
  it("is highlighted when nothing fits and asks only for what the ad needs", async () => {
    list.mockResolvedValue(base);
    generate.mockResolvedValue({
      ...base,
      ai_job: { job_id: "j1", status: "running", asked: 4, made: 0, started_at: "2026-12-03T10:00:00Z" },
    });
    show();
    const btn = await screen.findByRole("button", { name: /Make 4 pictures with AI/ });
    expect(btn.getAttribute("data-highlight")).toBe("true");
    fireEvent.click(btn);
    await waitFor(() => expect(generate).toHaveBeenCalledWith("br1", { for: "poster", count: 4 }));
    expect(await screen.findByText(/Making 4 pictures with AI/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /Making pictures/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says enough pictures fit and makes nothing when the ad needs none", async () => {
    list.mockResolvedValue({
      ...base,
      candidates: [1, 2, 3, 4].map((i) => ({ url: `https://inv.example.com/${i}.jpg`, source: "offering" as const, preselected: true, fits: true })),
      notes: [],
      ai_need: { poster: 0, video: 4 },
    });
    show();
    const btn = await screen.findByRole("button", { name: /Enough pictures fit/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.getAttribute("data-highlight")).toBeNull();
  });

  it("is hidden when the server cannot make pictures", async () => {
    list.mockResolvedValue({ ...base, can_make_with_ai: false });
    show();
    await screen.findByRole("button", { name: /Find more pictures/ });
    expect(screen.queryByRole("button", { name: /with AI/ })).toBeNull();
  });

  it("labels AI pictures Made with AI", async () => {
    list.mockResolvedValue({
      ...base,
      candidates: [{ url: "https://media.example.com/a1", source: "ai", brand_image_id: "a1", preselected: true, fits: true }],
    });
    show();
    expect(await screen.findByText("Made with AI")).toBeTruthy();
  });
});

describe("Stock photos before AI", () => {
  it("says it looks for stock first and labels stock tiles with their credit", async () => {
    list.mockResolvedValue({
      ...base,
      can_find_stock: true,
      candidates: [
        {
          url: "https://images.unsplash.com/photo-u1",
          source: "stock",
          stock_id: "unsplash:u1",
          preselected: true,
          fits: true,
          credit: {
            photographer: "Wanjiru K",
            photographer_url: "https://unsplash.com/@wanjiru?utm_source=marketflow&utm_medium=referral",
            provider: "unsplash",
            page_url: "https://unsplash.com/photos/u1?utm_source=marketflow&utm_medium=referral",
            licence: "Unsplash License",
            licence_url: "https://unsplash.com/license",
          },
        },
        { url: "https://shop.example.com/gel.jpg", source: "official", preselected: true, fits: true },
      ],
      ai_need: { poster: 2, video: 6 },
    });
    show();
    expect(await screen.findByText("Stock photo")).toBeTruthy();
    expect(screen.getByText("Official Forever photo")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Wanjiru K" }).getAttribute("href")).toContain("utm_source=marketflow");
    expect(screen.getByRole("link", { name: "Unsplash" }).getAttribute("href")).toContain("unsplash.com/photos/u1");
    const btn = screen.getByRole("button", { name: /Find 2 pictures \(stock, then AI\)/ });
    expect(btn.getAttribute("title")).toMatch(/Free stock photos first/);
  });
});

describe("jobSummary", () => {
  it("says what stock found and what AI made", () => {
    expect(jobSummary(2, 1)).toBe("Found 2 free stock photos and made 1 picture with AI. They are ticked.");
    expect(jobSummary(1, 0)).toBe("Found 1 free stock photo. It is ticked.");
    expect(jobSummary(0, 3)).toBe("3 pictures made with AI and ticked.");
  });
});

describe("aiPicturesNeeded", () => {
  it("is the limit minus the ticked pictures that fit, capped by the server", () => {
    const l: AssetCandidates = {
      ...base,
      candidates: [
        { url: "a", source: "offering", preselected: true, fits: true },
        { url: "b", source: "website", preselected: false, fits: false },
      ],
      ai_need: { poster: 3, video: 2 },
    };
    expect(aiPicturesNeeded(l, "poster", ["a", "b"], 4)).toBe(3);
    expect(aiPicturesNeeded(l, "video", ["a"], 8)).toBe(2);
    expect(aiPicturesNeeded({ ...l, ai_need: undefined }, "poster", [], 4)).toBe(4);
    expect(aiPicturesNeeded(undefined, "poster", [], 4)).toBe(0);
  });
});
