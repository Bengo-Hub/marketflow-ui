"use client";

import { useEffect } from "react";
import { Coins } from "lucide-react";
import { toast } from "sonner";
import { useCredits } from "@/hooks/use-billing";
import type { CreditSnapshot } from "@/lib/api/billing";
import { CREDITS_EXHAUSTED_TEXT, onCreditsExhausted } from "@/lib/api/credits-exhausted";
import { cn } from "@/lib/utils";
import { AddCreditsButton, useAddCredits } from "./add-credits";

/** True when the AI credits snapshot is known and empty (exempt and unlimited tenants never are). */
export function aiCreditsOut(snap: CreditSnapshot | undefined): boolean {
  if (!snap || snap.exempt || snap.unlimited) return false;
  return snap.bundle_balance + snap.quota_balance <= 0;
}

/**
 * Whether the business has run out of AI credits. While the balance loads, or when it cannot be
 * read, the answer is false: the APIs still refuse paid work at 0 credits, and the shared
 * handler shows the prompt then.
 */
export function useAiCreditsOut(): { out: boolean; balance: number | null; isLoading: boolean } {
  const credits = useCredits();
  const snap = credits.data?.find((s) => s.service === "ai_credits");
  const balance = snap && !snap.unlimited && !snap.exempt ? snap.bundle_balance + snap.quota_balance : null;
  return { out: aiCreditsOut(snap), balance, isLoading: credits.isLoading };
}

/**
 * The one "Buy AI credits to continue" prompt, shown wherever a credit-spending action is off
 * for lack of credits. `inline` is a short line for a form; the default is a small panel.
 */
export function BuyCreditsBadge({
  message,
  inline = false,
  className,
}: {
  message?: string;
  inline?: boolean;
  className?: string;
}) {
  const { canBuy } = useAddCredits();
  // Never billed (platform owner on their own account, exempt businesses): no buy prompt.
  if (!canBuy) return null;
  const link = (
    <AddCreditsButton service="ai_credits" variant={inline ? "link" : "default"} className={cn(inline && "h-auto p-0")}>
      Buy AI credits
    </AddCreditsButton>
  );
  if (inline) {
    return (
      <span className={cn("inline-flex flex-wrap items-center gap-1 text-sm text-amber-700 dark:text-amber-400", className)}>
        <Coins className="size-3.5" aria-hidden />
        {message ?? "Buy AI credits to continue."} {link}
      </span>
    );
  }
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm",
        className,
      )}
    >
      <span className="inline-flex items-center gap-2">
        <Coins className="size-4 text-amber-600" aria-hidden />
        {message ?? "Buy AI credits to continue."}
      </span>
      {link}
    </div>
  );
}

/**
 * Mounted once in the workspace shell: any request refused with credits_exhausted shows one toast
 * with the Buy AI credits button. Repeats within a few seconds share the same toast.
 */
export function CreditsExhaustedNotice() {
  const { open, canBuy } = useAddCredits();
  useEffect(
    () =>
      onCreditsExhausted((message) => {
        toast.warning(message || CREDITS_EXHAUSTED_TEXT, {
          id: "credits-exhausted",
          duration: 10_000,
          action: canBuy ? { label: "Buy AI credits", onClick: () => open("ai_credits") } : undefined,
        });
      }),
    [open, canBuy],
  );
  return null;
}
