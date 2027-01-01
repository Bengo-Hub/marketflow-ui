import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Boost } from "@/lib/api/ads";

const get = vi.fn();
const changeText = vi.fn();
const success = vi.fn();

vi.mock("sonner", () => ({ toast: { success: (s: string) => success(s), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/api/ads", async (orig) => {
  const real = await orig<typeof import("@/lib/api/ads")>();
  return { ...real, adsApi: { ...real.adsApi, get: (id: string) => get(id), changeText: (id: string, b: unknown) => changeText(id, b) } };
});

import { ChangeText } from "./change-text";

const show = (status = "failed") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ChangeText campaignId="c1" status={status} />
    </QueryClientProvider>,
  );

const stopped: Boost = {
  id: "c1", name: "Omega", status: "failed", budget: 2600, currency: "KES", goal: "sales", message: "Fill out our quick form", headline: "Omega-3",
  text_changeable: true, retryable: true, launch: { stage: "failed" },
};

beforeEach(() => {
  for (const f of [get, changeText, success]) f.mockReset();
});
afterEach(cleanup);

describe("ChangeText", () => {
  it("saves new words for a stopped ad and sends the person to Try again", async () => {
    get.mockResolvedValue(stopped);
    changeText.mockResolvedValue({ ...stopped, message: "Write to us on WhatsApp" });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change text" }));
    // The old text asks for a form, which the button does not open.
    expect(screen.getByRole("status")).toHaveTextContent(/asks people to fill out a form, but the button opens WhatsApp/);
    const save = screen.getByRole("button", { name: "Save text" });
    expect(save).toBeDisabled(); // nothing changed yet
    fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Omega-3 in Nairobi" } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(changeText).toHaveBeenCalledWith("c1", { message: "Fill out our quick form", headline: "Omega-3 in Nairobi" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("The new text is saved. Press Try again when you are ready."));
    expect(screen.queryByRole("button", { name: "Save text" })).not.toBeInTheDocument();
  });

  it("keeps the window open with the reason when it is refused", async () => {
    get.mockResolvedValue(stopped);
    changeText.mockRejectedValue({ response: { status: 409, data: { error: "this ad was changed a moment ago; open it again", code: "conflict" } } });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change text" }));
    fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "Other" } });
    fireEvent.click(screen.getByRole("button", { name: "Save text" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/changed a moment ago/i);
  });

  it("shows nothing for an ad that ran or runs", async () => {
    get.mockResolvedValue({ ...stopped, status: "paused", text_changeable: false });
    const { container } = show("paused");
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    cleanup();
    get.mockReset();
    expect(show("active").container).toBeEmptyDOMElement();
    expect(get).not.toHaveBeenCalled();
  });
});
