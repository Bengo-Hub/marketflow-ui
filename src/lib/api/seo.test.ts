import { describe, expect, it, vi } from "vitest";

vi.mock("./client", () => ({
  apiClient: { get: vi.fn(() => Promise.reject({ response: { status: 403 } })) },
}));

import { pct, seoApi } from "./seo";
import { connectErrorHelp, connectErrorText } from "@/lib/integrations/connect-result";

describe("seo", () => {
  it("formats a CTR", () => {
    expect(pct(0.004)).toBe("0.4%");
    expect(pct(0.25)).toBe("25%");
  });

  it("hides the search themes when the plan lacks them", async () => {
    await expect(seoApi.searchThemes()).resolves.toBeNull();
  });

  it("explains a Search Console connect with no verified site", () => {
    expect(connectErrorText("search_console", "no_account")).toMatch(/verified site in Search Console/);
    expect(connectErrorHelp("search_console", "no_account")?.href).toContain("search.google.com/search-console");
  });
});
