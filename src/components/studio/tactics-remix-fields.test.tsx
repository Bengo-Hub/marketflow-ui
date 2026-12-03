import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
// The lock shows which plan code wraps which part of the form.
vi.mock("@bengo-hub/shared-ui-lib/subscription", () => ({
  FeatureLock: ({ feature, mode, children }: { feature: string; mode?: string; children: ReactNode }) => (
    <div data-testid={`lock-${feature}`} data-mode={mode}>
      {children}
    </div>
  ),
}));
vi.mock("@/lib/api/marketing-os", () => ({
  marketingOsApi: { tactics: vi.fn().mockResolvedValue([]), remix: vi.fn() },
}));

import { FEATURE_AD_REMIX, FEATURE_AD_TACTICS, TacticsRemixFields } from "./tactics-remix-fields";

describe("TacticsRemixFields plan locks", () => {
  it("badges the tactics picker and the remix field with their plan codes", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <TacticsRemixFields value={{ tactics: [] }} onChange={() => {}} />
      </QueryClientProvider>,
    );
    const tactics = screen.getByTestId(`lock-${FEATURE_AD_TACTICS}`);
    expect(tactics.getAttribute("data-mode")).toBe("badge");
    expect(tactics.querySelector('[aria-label="Tactics"]')).not.toBeNull();
    expect(screen.getByTestId(`lock-${FEATURE_AD_REMIX}`).getAttribute("data-mode")).toBe("badge");
  });
});
