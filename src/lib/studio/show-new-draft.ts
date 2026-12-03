/** The id of the Studio column that lists an ad's drafts (posters and video ads). */
export const DRAFTS_ANCHOR = "studio-drafts";

/**
 * Brings the drafts into view after a poster or video ad is started, so the owner sees the new
 * card being made instead of a form that seems to do nothing (owner, 2026-12-03: a toast alone is
 * not enough). The page scrolls to the top of the drafts; on a phone they sit below the form.
 */
export function showNewDraft(doc: Document | undefined = typeof document === "undefined" ? undefined : document): void {
  const el = doc?.getElementById(DRAFTS_ANCHOR);
  if (!el) return;
  const reduce = doc?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}
