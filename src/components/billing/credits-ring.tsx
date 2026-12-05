"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowUpCircle, Coins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useTenantSubscription } from "@/hooks/use-billing";
import { billingHref } from "@/lib/urls";
import { cn } from "@/lib/utils";
import { AddCreditsButton } from "./add-credits";
import { CreditsFigures, sharePercent, useCreditsState, type CreditsState } from "./credits-state";

// The numbers live in credits-state.tsx, shared with the billing page's AI credits card.
export { creditsRingState, includedLine, useCreditsState, type CreditsState } from "./credits-state";

const strokeFor = (level: CreditsState["level"]) =>
  level === "out" ? "stroke-destructive" : level === "low" ? "stroke-amber-500" : "stroke-primary";

/**
 * The avatar with the AI credits ring around it (owner, 2026-12-05): the ring shows the share of
 * credits left over left plus used this month. Without a ring (platform tenant, exempt, unlimited) the avatar shows
 * as it is.
 */
export function AvatarCreditsRing({ state, children }: { state: CreditsState | null; children: ReactNode }) {
  if (!state) return <>{children}</>;
  const r = 19;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex h-10 w-10 items-center justify-center">
      <svg viewBox="0 0 42 42" className="absolute inset-0 h-10 w-10 -rotate-90" aria-hidden>
        <circle cx="21" cy="21" r={r} fill="none" strokeWidth="2.5" className="stroke-muted" />
        <circle
          cx="21"
          cy="21"
          r={r}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - state.share)}
          className={cn(strokeFor(state.level), "transition-[stroke-dashoffset] duration-500")}
        />
      </svg>
      {children}
    </span>
  );
}

/** The plain words for the ring, for the trigger's label. */
export function creditsLabel(state: CreditsState | null): string {
  if (!state) return "";
  if (state.level === "out") return "No AI credits left";
  return `${sharePercent(state)}% of AI credits left`;
}

/** The credits summary at the top of the account menu: left, used this month, the plan's included credits, workspace. */
export function CreditsSummaryCard({ state, workspace }: { state: CreditsState | null; workspace?: string }) {
  const sub = useTenantSubscription();
  if (!state) return null;
  const pct = sharePercent(state);
  const bar = state.level === "out" ? "bg-destructive" : state.level === "low" ? "bg-amber-500" : "bg-primary";
  return (
    <div className="m-2 rounded-xl border bg-muted/40 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Coins className="size-4 text-primary" aria-hidden /> AI credits
        </span>
        <span className="text-xs text-muted-foreground">{pct}% left</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className={cn("h-full rounded-full", bar)} style={{ width: `${pct}%` }} />
      </div>
      <CreditsFigures state={state} className="mt-3" />
      <p className="mt-3 truncate text-xs text-muted-foreground">
        {workspace ? <span className="font-medium text-foreground">{workspace}</span> : null}
        {workspace && sub.data?.plan_name ? " · " : null}
        {sub.data?.plan_name ? `${sub.data.plan_name} plan` : null}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <AddCreditsButton service="ai_credits" className="w-full" />
        <a href={billingHref()} className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-full")}>
          <ArrowUpCircle aria-hidden /> Upgrade
        </a>
      </div>
    </div>
  );
}

/**
 * A notice on the dashboard and other key pages when AI credits run low or out, with the next
 * step. Nothing shows while credits are fine, or for the platform tenant, exempt or unlimited.
 */
export function CreditsNotice({ className }: { className?: string }) {
  const state = useCreditsState();
  const { orgSlug } = useParams<{ orgSlug?: string }>();
  if (!state || state.level === "ok") return null;
  const out = state.level === "out";
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm",
        out ? "border-destructive/40 bg-destructive/5" : "border-amber-500/50 bg-amber-500/10",
        className,
      )}
    >
      <span className="inline-flex items-center gap-2">
        <Coins className={cn("size-4", out ? "text-destructive" : "text-amber-600")} aria-hidden />
        {out
          ? "Your AI credits have run out. Ads, posters and videos wait until you add credits."
          : `Only ${state.left.toLocaleString()} AI credits left (${sharePercent(state)}% of this month's). Add credits so your ads keep going.`}
      </span>
      <span className="flex gap-2">
        <AddCreditsButton service="ai_credits">Add credits</AddCreditsButton>
        {orgSlug && (
          <Link href={`/${orgSlug}/settings/billing`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            See usage
          </Link>
        )}
      </span>
    </div>
  );
}
