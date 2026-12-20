import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { integrationsApi } from "@/lib/api/integrations";
import { GbpLocationPicker } from "./gbp-location-picker";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const show = (canManage = true, onDone?: () => void) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <GbpLocationPicker canManage={canManage} onDone={onDone} />
    </QueryClientProvider>,
  );

describe("GbpLocationPicker", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("lists the locations and saves the one picked", async () => {
    vi.spyOn(integrationsApi, "gbpLocations").mockResolvedValue([
      { location: "accounts/1/locations/9", title: "The Nook", address: "Kilimani, Nairobi", current: false },
      { location: "accounts/1/locations/8", title: "The Nook Westlands", current: true },
    ]);
    const choose = vi.spyOn(integrationsApi, "gbpChooseLocation").mockResolvedValue();
    const done = vi.fn();
    show(true, done);
    expect(await screen.findByText("The Nook")).toBeInTheDocument();
    expect(screen.getByText("Kilimani, Nairobi")).toBeInTheDocument();
    expect(screen.getByText("In use")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use this location" }));
    await waitFor(() => expect(choose.mock.calls[0]?.[0]).toBe("accounts/1/locations/9"));
    await waitFor(() => expect(done).toHaveBeenCalled());
  });

  it("offers no choice to someone who cannot manage it", async () => {
    vi.spyOn(integrationsApi, "gbpLocations").mockResolvedValue([{ location: "accounts/1/locations/9", title: "The Nook", current: false }]);
    show(false);
    expect(await screen.findByText("The Nook")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use this location" })).toBeNull();
  });
});
