// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHUNK_RELOAD_SCRIPT } from "./chunk-reload";

describe("CHUNK_RELOAD_SCRIPT", () => {
  const reload = vi.fn();
  beforeEach(() => {
    sessionStorage.clear();
    reload.mockClear();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, writable: true, configurable: true });
    new Function(CHUNK_RELOAD_SCRIPT)();
  });
  afterEach(() => vi.useRealTimers());

  function failScript(src: string) {
    const s = document.createElement("script");
    s.src = src;
    document.head.appendChild(s);
    s.dispatchEvent(new Event("error"));
  }

  it("reloads once when a Next chunk fails to load, never twice within 30 seconds", () => {
    failScript("https://marketflow.codevertexafrica.com/_next/static/chunks/app/layout-7eb71bf1a633af40.js");
    failScript("https://marketflow.codevertexafrica.com/_next/static/chunks/28-9e684816a8b5faa1.js");
    expect(reload).toHaveBeenCalled();
    const calls = reload.mock.calls.length;
    failScript("https://marketflow.codevertexafrica.com/_next/static/chunks/8054-dcc24630f496fa4a.js");
    expect(reload.mock.calls.length).toBe(calls);
  });

  it("ignores scripts that are not the app's own chunks", () => {
    failScript("https://static.cloudflareinsights.com/beacon.min.js");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads on a ChunkLoadError promise rejection", () => {
    const ev = new Event("unhandledrejection") as Event & { reason?: unknown };
    ev.reason = { name: "ChunkLoadError", message: "Loading chunk 7177 failed." };
    window.dispatchEvent(ev);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
