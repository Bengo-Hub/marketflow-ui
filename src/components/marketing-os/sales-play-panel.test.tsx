import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const saveSettings = vi.fn();
vi.mock("@/lib/api/marketing-os", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/api/marketing-os")>();
  return { ...real, marketingOsApi: { ...real.marketingOsApi, saveSettings: (...a: unknown[]) => saveSettings(...a) } };
});

import { SalesPlayPanel } from "./sales-play-panel";

afterEach(() => {
  cleanup();
  saveSettings.mockReset();
});

const standard = {
  delivery: "Yes, countrywide.",
  couriers: [{ name: "Easy Coach", price: "about KES 300", towns: ["Kisumu", "Kisii"], note: "at its office" }],
  proof: [{ text: "A rally in Stockholm.", source: "ThisDay", url: "https://example.com/r" }],
};
const show = (saved: object, inherited?: object) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SalesPlayPanel saved={saved} inherited={inherited} orgSlug="acme" />
    </QueryClientProvider>,
  );

describe("SalesPlayPanel", () => {
  it("sends delivery, couriers and stories in the shape marketflow-api reads", async () => {
    saveSettings.mockResolvedValue({ daily_brief: true });
    show(standard, standard);
    expect(screen.getByText("Standard for your type of business")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Courier 1 towns"), { target: { value: " Kisumu, , Siaya " } });
    fireEvent.click(screen.getByRole("button", { name: /Add a story/ }));
    fireEvent.change(screen.getByLabelText("Story 2"), { target: { value: "Our trip in June." } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saveSettings).toHaveBeenCalledTimes(1));
    expect(saveSettings.mock.calls[0][0]).toEqual({
      sales_play: {
        delivery: "Yes, countrywide.",
        couriers: [{ name: "Easy Coach", price: "about KES 300", towns: ["Kisumu", "Siaya"], note: "at its office" }],
        proof: [standard.proof[0], { text: "Our trip in June.", source: "", url: "" }],
      },
    });
  });

  it("fills in the standard again after a change", () => {
    show({ delivery: "Pick-up only.", couriers: [], proof: [] }, standard);
    fireEvent.click(screen.getByRole("button", { name: "Fill in the standard again" }));
    expect((screen.getByLabelText("How you deliver") as HTMLTextAreaElement).value).toBe("Yes, countrywide.");
    expect((screen.getByLabelText("Courier 1 name") as HTMLInputElement).value).toBe("Easy Coach");
  });

  it("offers no standard to a business type without one, and stops a text that is too long", () => {
    show({ delivery: "", couriers: [], proof: [] }, { delivery: "", couriers: [], proof: [] });
    expect(screen.queryByText(/standard/i)).toBeNull();
    fireEvent.change(screen.getByLabelText("How you deliver"), { target: { value: "x".repeat(601) } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
