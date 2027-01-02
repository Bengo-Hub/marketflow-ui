import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PWAUpdateBanner } from "./pwa-update-banner";
import { page } from "@/hooks/use-pwa-update";

type Waiting = { state: string; postMessage: ReturnType<typeof vi.fn> };

/** A browser whose page is, or is not yet, under a service worker. */
function browser(controller: object | null, waiting: Waiting | null = null) {
  const container = Object.assign(new EventTarget(), {
    controller,
    ready: Promise.resolve(Object.assign(new EventTarget(), { waiting, installing: null, update: async () => {} })),
  });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
  return container;
}

const button = () => screen.queryByRole("button", { name: "Update now" });

// The page used to load again on every change of worker, also in the middle of a form.
describe("PWAUpdateBanner", () => {
  beforeEach(() => {
    vi.spyOn(page, "reload").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("stays quiet when the first worker takes the page over", async () => {
    const sw = browser(null);
    render(<PWAUpdateBanner />);
    await act(async () => { sw.dispatchEvent(new Event("controllerchange")); });
    expect(page.reload).not.toHaveBeenCalled();
    expect(button()).toBeNull();
  });

  it("offers the new version when another tab updated, and loads it on request", async () => {
    const sw = browser({});
    render(<PWAUpdateBanner />);
    await act(async () => { sw.dispatchEvent(new Event("controllerchange")); });
    expect(page.reload).not.toHaveBeenCalled();
    fireEvent.click(button()!);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it("switches to the waiting version on request and loads the page once it has taken over", async () => {
    const waiting: Waiting = { state: "installed", postMessage: vi.fn() };
    const sw = browser({}, waiting);
    await act(async () => { render(<PWAUpdateBanner />); });
    fireEvent.click(button()!);
    expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(page.reload).not.toHaveBeenCalled();
    await act(async () => { sw.dispatchEvent(new Event("controllerchange")); });
    expect(page.reload).toHaveBeenCalledTimes(1);
  });
});
