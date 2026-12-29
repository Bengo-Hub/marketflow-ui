import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { GoogleAssets } from "@/lib/api/google-assets";

const get = vi.fn();
vi.mock("@/lib/api/google-assets", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/google-assets")>()),
  googleAssetsApi: { get: (...a: unknown[]) => get(...a) },
}));

import { GoogleAssetsPanel } from "./google-assets-panel";

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <GoogleAssetsPanel accountId="acc" campaignId="1" />
    </QueryClientProvider>,
  );
}

const answer: GoogleAssets = {
  campaign_id: "1",
  read_at: new Date().toISOString(),
  want_sitelinks: 6,
  groups: [
    { id: "1", name: "Asset Group 1", ad_strength: "POOR", status: "PAUSED", missing: [{ field: "HEADLINE", have: 0, want: 11 }] },
    {
      id: "2", name: "Asset Group 1 (lead page)", ad_strength: "PENDING", status: "ENABLED",
      missing: [{ field: "YOUTUBE_VIDEO", have: 0, want: 3 }, { field: "PORTRAIT_MARKETING_IMAGE", have: 1, want: 2 }],
    },
  ],
  extras: [
    { kind: "sitelink", text: "See our products", url: "https://shop.example.com/p", source: "ours" },
    { kind: "lead_form", text: "Shop lead form", source: "ours" },
  ],
  google_made: [],
};

afterEach(cleanup);

// Owner, 2026-12-28: the panel said Poor and 0 made by Google while Google was rating the ad again.
describe("GoogleAssetsPanel", () => {
  it("says Google is rating again, what is missing, and what stands under every ad", async () => {
    get.mockResolvedValue(answer);
    mount();
    expect(await screen.findByText("Google is rating it again")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(screen.getByText(/^3 videos of your own/)).toBeTruthy();
    expect(screen.getByText("1 more tall picture")).toBeTruthy();
    // A paused group needs nothing.
    expect(screen.queryByText("11 headlines")).toBeNull();
    expect(screen.getByText("Sitelinks: 1 of the 6 Google advises")).toBeTruthy();
    expect(screen.getByText("Shop lead form")).toBeTruthy();
    expect(screen.getByText(/Google has made nothing by itself/)).toBeTruthy();
  });

  it("reads again when asked", async () => {
    get.mockReset().mockResolvedValue({ ...answer, google_made: [{ id: "7", field_type: "", source: "google", type: "YOUTUBE_VIDEO" }] });
    mount();
    expect(await screen.findByText(/Google made 1 video by itself/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Read again" }));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it("claims nothing about what Google did not answer", async () => {
    get.mockReset().mockResolvedValue({ campaign_id: "1", groups: [] });
    mount();
    expect(await screen.findByText("This campaign has no asset groups.")).toBeTruthy();
    expect(screen.queryByText(/Google has made nothing/)).toBeNull();
    expect(screen.queryByText("Under every ad of the campaign")).toBeNull();
  });
});
