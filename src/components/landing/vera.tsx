"use client";

import { useEffect, type ReactNode } from "react";
import { VERA_ATTRIBUTES } from "@/lib/landing/content";
import { AI_API_URL } from "@/lib/urls";

const SCRIPT_ID = "vera-widget-script";

declare global {
  interface Window {
    __veraLoaded?: boolean;
  }
}

/** Adds the widget script once. The widget reads its options from this tag's data attributes. */
function loadVera(onLoad?: () => void) {
  const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (existing) {
    if (onLoad) {
      if (existing.dataset.ready === "true") onLoad();
      else existing.addEventListener("load", onLoad, { once: true });
    }
    return;
  }
  const s = document.createElement("script");
  s.id = SCRIPT_ID;
  s.async = true;
  s.src = "/widget/chat.js";
  Object.assign(s.dataset, VERA_ATTRIBUTES, { apiUrl: AI_API_URL });
  s.addEventListener("load", () => (s.dataset.ready = "true"), { once: true });
  if (onLoad) s.addEventListener("load", onLoad, { once: true });
  document.body.appendChild(s);
}

/**
 * Vera, MarketFlow's own assistant (the codevertex tenant), on the home page (owner 2026-12-01).
 * The script is added after hydration, once the browser is idle, so it never holds up the first
 * paint or React's hydration (the widget adds its own element to <body>; the Codevertex website
 * moved to this for the same reason). It leaves with the page: a client-side move into the
 * workspace removes it.
 */
export function VeraLoader() {
  useEffect(() => {
    // Safari has no requestIdleCallback; a short timer stands in.
    const idle = "requestIdleCallback" in window;
    const id = idle ? window.requestIdleCallback(() => loadVera(), { timeout: 4000 }) : window.setTimeout(() => loadVera(), 2500);
    return () => {
      if (idle) window.cancelIdleCallback(id);
      else window.clearTimeout(id);
      document.getElementById(SCRIPT_ID)?.remove();
      document.getElementById("vera-root")?.remove();
      window.__veraLoaded = false;
    };
  }, []);
  return null;
}

/**
 * Opens the chat. Once the widget is on the page its own listener answers data-vera-open; a click
 * before then loads it at once and opens the panel when it is ready.
 */
export function AskVeraButton({ className, children }: { className: string; children: ReactNode }) {
  return (
    <button
      type="button"
      data-vera-open
      className={className}
      onClick={(e) => {
        const button = e.currentTarget;
        if (document.getElementById(SCRIPT_ID)?.dataset.ready === "true") return;
        loadVera(() => button.click());
      }}
    >
      {children}
    </button>
  );
}
