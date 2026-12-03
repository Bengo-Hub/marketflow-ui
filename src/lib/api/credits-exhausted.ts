/**
 * Paid AI work refused because the business has no AI credits left. marketflow-api and
 * marketflow-ai answer it the same way: 402 with code credits_exhausted (in `error` or `code`).
 * Other 402s are plan refusals (usage_limit_exceeded, plan_required, autopilot_limit_reached) and
 * keep their own prompts.
 */
export const CREDITS_EXHAUSTED = "credits_exhausted";

export const CREDITS_EXHAUSTED_TEXT = "Your AI credits are used up. Buy AI credits to continue.";

type ErrorBody = { error?: unknown; code?: unknown; message?: unknown };

function body(e: unknown): { status?: number; data?: ErrorBody } | undefined {
  return (e as { response?: { status?: number; data?: ErrorBody } })?.response;
}

/** True for a credits refusal from either API (an axios error, or a ChatError with status and code). */
export function isCreditsExhausted(e: unknown): boolean {
  const res = body(e);
  if (res) {
    const d = res.data;
    return res.status === 402 && (d?.error === CREDITS_EXHAUSTED || d?.code === CREDITS_EXHAUSTED);
  }
  const plain = e as { status?: unknown; code?: unknown } | null;
  return !!plain && plain.status === 402 && plain.code === CREDITS_EXHAUSTED;
}

/** The server's own sentence for a credits refusal, else the default. */
export function creditsExhaustedMessage(e: unknown): string {
  const d = body(e)?.data;
  if (typeof d?.message === "string" && d.message) return d.message;
  if (typeof d?.error === "string" && d.error && d.error !== CREDITS_EXHAUSTED) return d.error;
  return CREDITS_EXHAUSTED_TEXT;
}

type Listener = (message: string) => void;
const listeners = new Set<Listener>();

/** Subscribes to credits refusals seen by the API clients; returns the unsubscribe. */
export function onCreditsExhausted(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Called once per refused request by the API clients' response interceptor. */
export function reportCreditsExhausted(message: string = CREDITS_EXHAUSTED_TEXT) {
  for (const fn of listeners) fn(message);
}
