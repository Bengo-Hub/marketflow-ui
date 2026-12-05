"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowUpCircle, Coins } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { useCredits, useTenantSubscription, useUsage } from "@/hooks/use-billing";
import type { CreditSnapshot, UsageMetric } from "@/lib/api/billing";
import { billingHref } from "@/lib/urls";
import { cn } from "@/lib/utils";
import { BUY_AI_CREDITS_URL } from "./buy-credits-badge";

/** Below this share of the period's credits left, the ring and notice turn amber; at none, red. */
const LOW_SHARE = 0.2;

export type CreditsState = { left: number; used: number; total: number; share: number; level: "ok" | "low" | "out" };

/**
 * How full the ring is: credits left over what the period had (left plus spent this period).
 * With nothing spent yet it is full. Exempt and unlimited businesses (the platform tenant among
 * them) have no ring (null).
 */
export function creditsRingState(snap: CreditSnapshot | undefined, metric: UsageMetric | undefined): CreditsState | null {
  if (!snap || snap.exempt || snap.unlimited) return null;
  const left = Math.max(0, snap.bundle_balance + snap.quota_balance);
  const used = Math.max(0, metric?.used ?? 0);
  const total = left + used;
  const share = total > 0 ? left / total : 0;
  const level: CreditsState["level"] = left <= 0 ? "out" : share < LOW_SHARE ? "low" : "ok";
  return { left, used, total, share, level };
}

/** The business's AI credits as the ring, card and notice show them. */
export function useCreditsState(): CreditsState | null {
  const credits = useCredits();
  const usage = useUsage();
  const snap = credits.data?.find((s) => s.service === "ai_credits");
  const metric = usage.data?.metrics.find((m) => m.key === "ai_credits_monthly");
  return creditsRingState(snap, metric);
}

const strokeFor = (level: CreditsState["level"]) =>
  level === "out" ? "stroke-destructive" : level === "low" ? "stroke-amber-500" : "stroke-primary";

/**
 * The avatar with the AI credits ring around it (owner, 2026-12-05): the ring shows the share of
 * the period's credits left. Without a ring (platform tenant, exempt, unlimited) the avatar shows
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
  return `${Math.round(state.share * 100)}% of AI credits left`;
}

/** The credits summary at the top of the account menu: balance, total, remaining, plan, workspace. */
export function CreditsSummaryCard({ state, workspace }: { state: CreditsState | null; workspace?: string }) {
  const sub = useTenantSubscription();
  if (!state) return null;
  const pct = Math.round(state.share * 100);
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
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-muted-foreground">Balance</dt>
          <dd className="font-semibold tabular-nums">{state.left.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Used</dt>
          <dd className="font-semibold tabular-nums">{state.used.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="font-semibold tabular-nums">{state.total.toLocaleString()}</dd>
        </div>
      </dl>
      <p className="mt-3 truncate text-xs text-muted-foreground">
        {workspace ? <span className="font-medium text-foreground">{workspace}</span> : null}
        {workspace && sub.data?.plan_name ? " · " : null}
        {sub.data?.plan_name ? `${sub.data.plan_name} plan` : null}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a href={BUY_AI_CREDITS_URL} className={cn(buttonVariants({ size: "sm" }), "w-full")}>
          <Coins aria-hidden /> Add credits
        </a>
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
          : `Only ${state.left.toLocaleString()} AI credits left (${Math.round(state.share * 100)}% of this period). Add credits so your ads keep going.`}
      </span>
      <span className="flex gap-2">
        <a href={BUY_AI_CREDITS_URL} className={buttonVariants({ size: "sm" })}>
          Add credits
        </a>
        {orgSlug && (
          <Link href={`/${orgSlug}/settings/billing`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            See usage
          </Link>
        )}
      </span>
    </div>
  );
}
