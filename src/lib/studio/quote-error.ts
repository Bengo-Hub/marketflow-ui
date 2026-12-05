import { apiErrorMessage } from "@/lib/api/errors";

const RETRY = "The price could not be worked out right now. Try again in a minute.";

/**
 * What the Studio says when a render quote fails (owner, 2026-12-05). A refusal (4xx) names what
 * to fix in this ad, such as a scene that needs a storyboard still or a photo, so its own words are
 * shown; waiting a minute never fixes it. Only an outage (5xx, no reply) asks to try again.
 */
export function quoteErrorText(e: unknown): string {
  const status = (e as { response?: { status?: number } })?.response?.status;
  if (typeof status === "number" && status >= 400 && status < 500) {
    const why = apiErrorMessage(e, "");
    return why ? `The price can't be worked out yet: ${why}` : "This ad needs a change before it can be priced. Check each scene, then try again.";
  }
  return RETRY;
}
