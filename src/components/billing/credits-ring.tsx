"use client";

import { Plus } from "lucide-react";
import { useCredits, useUsage } from "@/hooks/use-billing";
import type { CreditSnapshot, UsageMetric } from "@/lib/api/billing";
import { cn } from "@/lib/utils";
import { BUY_AI_CREDITS_URL } from "./buy-credits-badge";

/** Below this share of the period's credits left, the ring turns amber; at none, red. */
const LOW_SHARE = 0.2;

/**
 * How full the ring is: credits left over what the period had (left plus spent this period).
 * With nothing spent yet it is full. Exempt and unlimited businesses have no ring (null).
 */
export function creditsRingState(snap: CreditSnapshot | undefined, metric: UsageMetric | undefined) {
  if (!snap || snap.exempt || snap.unlimited) return null;
  const left = Math.max(0, snap.bundle_balance + snap.quota_balance);
  const used = Math.max(0, metric?.used ?? 0);
  const total = left + used;
  const share = total > 0 ? left / total : 0;
  const level: "ok" | "low" | "out" = left <= 0 ? "out" : share < LOW_SHARE ? "low" : "ok";
  return { left, used, share, level };
}

/**
 * The AI credits ring next to the profile: credits left as a circle, with "Add credits" one tap
 * away (the billing page with AI credits chosen).
 */
export function CreditsRing({ className }: { className?: string }) {
  const credits = useCredits();
  const usage = useUsage();
  const snap = credits.data?.find((s) => s.service === "ai_credits");
  const metric = usage.data?.metrics.find((m) => m.key === "ai_credits_monthly");
  const state = creditsRingState(snap, metric);
  if (!state) return null;

  const r = 15;
  const c = 2 * Math.PI * r;
  const stroke = state.level === "out" ? "stroke-destructive" : state.level === "low" ? "stroke-amber-500" : "stroke-primary";
  const label =
    state.level === "out"
      ? "No AI credits left. Add credits to keep making ads."
      : `${state.left.toLocaleString()} AI credits left${state.used > 0 ? `, ${state.used.toLocaleString()} used this period` : ""}. Add credits.`;

  return (
    <a
      href={BUY_AI_CREDITS_URL}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-background/60 pl-1 pr-2.5 text-sm transition-colors hover:border-primary/40 hover:bg-accent",
        className,
      )}
    >
      <span className="relative inline-flex size-8 items-center justify-center">
        <svg viewBox="0 0 36 36" className="size-8 -rotate-90" aria-hidden>
          <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-muted" />
          <circle
            cx="18"
            cy="18"
            r={r}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - state.share)}
            className={cn(stroke, "transition-[stroke-dashoffset] duration-500")}
          />
        </svg>
        <Plus className="absolute size-3.5 text-foreground" aria-hidden />
      </span>
      <span className="tabular-nums font-medium">{state.left.toLocaleString()}</span>
      <span className="hidden text-muted-foreground lg:inline">credits</span>
    </a>
  );
}
