"use client";

import { MessageCircle } from "lucide-react";
import { useCredits } from "@/hooks/use-billing";
import { isWhatsAppCredit, kes, type CreditSnapshot } from "@/lib/api/billing";
import { cn } from "@/lib/utils";
import { AddCreditsButton, useAddCredits } from "./add-credits";

/**
 * What is left for WhatsApp, in KES: the kinds have different prices and fill each other, so one
 * amount says more than four counts. Null while unknown and for a business that is never billed.
 */
export function whatsAppCreditsLeft(all: CreditSnapshot[] | undefined): { kes: number; out: boolean } | null {
  const kinds = (all ?? []).filter(isWhatsAppCredit);
  if (kinds.length === 0 || kinds.some((s) => s.exempt || s.unlimited || s.available === false)) return null;
  return {
    kes: kinds.reduce((sum, s) => sum + s.bundle_balance * s.unit_price_kes, 0),
    out: kinds.every((s) => s.bundle_balance + s.quota_balance <= 0),
  };
}

/**
 * Shown where automatic WhatsApp messages are switched on or go out (owner, 1 January 2027: a
 * business used follow-ups without ever being told they need credits).
 */
export function WhatsAppCreditsNote({ className }: { className?: string }) {
  const left = whatsAppCreditsLeft(useCredits().data);
  const { canBuy } = useAddCredits();
  if (!left || !canBuy) return null;
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-sm",
        left.out ? "border-warning/25 bg-warning/10" : "border-border bg-background/60",
        className,
      )}
    >
      <p className="flex min-w-0 flex-1 basis-64 items-start gap-2">
        <MessageCircle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className={left.out ? "text-foreground" : "text-muted-foreground"}>
          {left.out
            ? "You have no WhatsApp credits, so automatic messages are not sent on WhatsApp. Emails still go out free."
            : `Each WhatsApp message uses your WhatsApp credits. You have ${kes(left.kes)} left.`}
        </span>
      </p>
      <AddCreditsButton service="whatsapp" variant={left.out ? "default" : "outline"}>
        {left.out ? "Buy WhatsApp credits" : "Add credits"}
      </AddCreditsButton>
    </div>
  );
}
