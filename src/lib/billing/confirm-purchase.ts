/**
 * After Treasury says a credit bundle is paid, the page asks subscriptions-api to grant it and
 * only then reloads the balance, so the new credits show at once (owner, 2026-12-05). The ask is
 * repeated a few times while the payment is still settling, with a growing, jittered wait and a
 * hard cap; the payment event grants the purchase anyway if every ask comes back pending.
 */

export interface ConfirmRetry {
  attempts: number;
  baseMs: number;
  capMs: number;
}

function envInt(v: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? Math.floor(n) : fallback;
}

/** NEXT_PUBLIC_CREDIT_CONFIRM_ATTEMPTS, _BASE_MS and _CAP_MS override the defaults (6, 1.5 s, 10 s). */
export const CONFIRM_RETRY: ConfirmRetry = {
  attempts: envInt(process.env.NEXT_PUBLIC_CREDIT_CONFIRM_ATTEMPTS, 6, 1, 20),
  baseMs: envInt(process.env.NEXT_PUBLIC_CREDIT_CONFIRM_BASE_MS, 1500, 100, 30_000),
  capMs: envInt(process.env.NEXT_PUBLIC_CREDIT_CONFIRM_CAP_MS, 10_000, 500, 60_000),
};

/** The wait before ask number attempt+1: base doubled per attempt, capped, with full jitter in its upper half. */
export function confirmDelay(attempt: number, r: ConfirmRetry, random: () => number = Math.random): number {
  const ceiling = Math.min(r.capMs, r.baseMs * 2 ** Math.max(0, attempt - 1));
  return Math.round(ceiling / 2 + random() * (ceiling / 2));
}

export type ConfirmOutcome = "granted" | "pending" | "failed";

/**
 * Asks until the purchase is granted, the attempts run out ("pending": the payment event will
 * grant it) or the server refuses it ("failed"). A network error counts as one pending attempt.
 */
export async function confirmPurchase(
  ask: () => Promise<"granted" | "pending">,
  r: ConfirmRetry = CONFIRM_RETRY,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((res) => setTimeout(res, ms)),
  random: () => number = Math.random,
): Promise<ConfirmOutcome> {
  for (let attempt = 1; attempt <= r.attempts; attempt++) {
    try {
      if ((await ask()) === "granted") return "granted";
    } catch (e) {
      const status = (e as { response?: { status?: number } })?.response?.status;
      // 409: this payment will never grant (failed or another kind). 404: an older server without
      // the confirm route; the payment event grants it, so stop asking.
      if (status === 409) return "failed";
      if (status === 404) return "pending";
    }
    if (attempt < r.attempts) await sleep(confirmDelay(attempt, r, random));
  }
  return "pending";
}

const PENDING_KEY = "mf_credit_purchase";

/** A purchase paid on another page (card redirect): remembered so the return can confirm it. */
export interface PendingPurchase {
  intentId: string;
  slug: string;
  label: string;
}

export function rememberPendingPurchase(p: PendingPurchase) {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
  } catch {
    // storage off: the payment event still grants the credits
  }
}

/** Takes the remembered purchase of this business, if any (once). */
export function takePendingPurchase(slug: string): PendingPurchase | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null") as PendingPurchase | null;
    if (!p || p.slug !== slug || typeof p.intentId !== "string") return null;
    sessionStorage.removeItem(PENDING_KEY);
    return p;
  } catch {
    return null;
  }
}
