'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads the page again; its own object so that a test can watch it. */
export const page = { reload: () => window.location.reload() };

/**
 * Tells when a newer version waits and switches to it on request. The page loads again only when
 * this tab asked for it: the worker also takes over on a first visit and when another tab updates,
 * and a reload at that moment would throw away what someone is typing.
 */
export function usePWAUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | null = null;
    let controlled = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.ready.then((reg) => {
      registration = reg;
      if (reg.waiting) { setWaitingWorker(reg.waiting); setUpdateAvailable(true); }
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(w); setUpdateAvailable(true);
          }
        });
      });
    });
    const interval = setInterval(() => { registration?.update().catch(() => {}); }, 60_000);
    const onControllerChange = () => {
      if (asked.current) { page.reload(); return; }
      if (controlled) {
        // Another tab updated: nothing waits any more, so the button only has to load the page.
        setWaitingWorker(null);
        setUpdateAvailable(true);
      }
      controlled = true;
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => {
      clearInterval(interval);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    asked.current = true;
    if (waitingWorker?.state === 'installed') waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    else page.reload();
  }, [waitingWorker]);

  return { updateAvailable, applyUpdate };
}
