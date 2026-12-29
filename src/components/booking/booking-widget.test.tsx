import { act } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingWidget } from "./booking-widget";

vi.mock("@/lib/api/public", async (load) => ({
  ...(await load<typeof import("@/lib/api/public")>()),
  getBookingOptions: () => new Promise(() => {}),
  getBookingDays: () => new Promise(() => {}),
}));

describe("BookingWidget on a page the server wrote", () => {
  let root: Root | undefined;
  afterEach(() => act(() => root?.unmount()));

  it("leaves the day names to the browser, so the page is not drawn twice", async () => {
    const box = document.createElement("div");
    box.innerHTML = renderToString(<BookingWidget tenantSlug="glow-shop" />);
    const days = () => [...box.querySelectorAll("button[aria-pressed]")].map((b) => b.textContent ?? "");
    expect(days()).toHaveLength(28);
    expect(days().join("").trim()).toBe("");

    const redrawn = vi.fn();
    await act(async () => {
      root = hydrateRoot(box, <BookingWidget tenantSlug="glow-shop" />, { onRecoverableError: redrawn });
    });
    expect(redrawn).not.toHaveBeenCalled();
    expect(days().every((d) => /\d/.test(d))).toBe(true);
  });
});
