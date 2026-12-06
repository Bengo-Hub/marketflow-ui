import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
const get = vi.fn();
vi.mock("./client", () => ({
  apiClient: { post: (...a: unknown[]) => post(...a), get: (...a: unknown[]) => get(...a) },
  aiClient: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));

import { videoAdsApi } from "./video-ads";
import { creativeApi } from "./creative";

describe("hook B, story covers and the poster quote", () => {
  beforeEach(() => {
    post.mockReset().mockResolvedValue({ data: {} });
    get.mockReset().mockResolvedValue({ data: {} });
  });

  it("sends hook B as marketflow-api's HookVariant decodes it", async () => {
    await videoAdsApi.hookVariant({ id: "v1", hook: "Why did the till stop?" });
    expect(post).toHaveBeenCalledWith("/api/v1/creative/versions/v1/hook-variant", { hook: "Why did the till stop?" });
  });

  it("sends a cover as StoryCoverInput, without the brief id in the body", async () => {
    await videoAdsApi.storyCover({ briefId: "b1", scope: "series", tier: "premium", format: "1080x1350" });
    expect(post).toHaveBeenCalledWith("/api/v1/creative/briefs/b1/story-cover", { scope: "series", tier: "premium", format: "1080x1350" });
  });

  it("asks the poster quote for the tier and the format", async () => {
    await creativeApi.quote("t1", "premium", 1, "1080x1350");
    expect(get).toHaveBeenCalledWith("/api/v1/os/creative/quote", {
      params: { tier: "premium", count: 1, format: "1080x1350" },
      headers: { "X-Tenant-ID": "t1" },
    });
  });
});
