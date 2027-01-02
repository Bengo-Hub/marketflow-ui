"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { BarChart3, CreditCard, Info, Wallet } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ErrorState, GlassPanel, PageHeader, StatusBadge } from "@/components/ui-kit";
import { useCredits, useLegacyWallet, useTenantSubscription, useUsage } from "@/hooks/use-billing";
import { kes, type UsageMetric } from "@/lib/api/billing";
import { plansHref } from "@/lib/onboarding/quick-start";
import { cn } from "@/lib/utils";
import { UsageCard } from "@/components/billing/usage-card";
import { CreditCardsGrid, PurchaseIssuesNotice } from "@/components/billing/credit-panels";
import { useAddCredits } from "@/components/billing/add-credits";
import { useAuthStore } from "@/store/auth-store";
import { useSubscription } from "@/hooks/use-subscription";

const dateFmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" });

function UsageRow({ m }: { m: UsageMetric }) {
  const capped = m.limit > 0;
  const pct = capped ? Math.min(100, Math.round((m.used / m.limit) * 100)) : 0;
  return (
    <li className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{m.name}</span>
        <span className="tabular text-muted-foreground">
          {m.used.toLocaleString()} {capped ? `of ${m.limit.toLocaleString()}` : "used, no limit"}
        </span>
      </div>
      {capped && (
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={m.name}>
          <div className={cn("h-full rounded-full", pct >= 90 ? "bg-destructive" : pct >= 75 ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
        </div>
      )}
    </li>
  );
}

export default function BillingPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const user = useAuthStore((s) => s.user);
  const { isSubscriptionExempt } = useSubscription();
  const sub = useTenantSubscription();
  const usage = useUsage();
  const credits = useCredits();
  const wallet = useLegacyWallet();
  // Bundles are bought through the shared Add credits flow (components/billing/add-credits.tsx),
  // the same one every refill prompt opens, so the payment and the balance reload are one path.
  const { buy, buying, buyError } = useAddCredits();

  const walletBalance = Number(wallet.data?.balance ?? 0);

  // The platform owner viewing another business (picked in the top nav) sees that business's plan,
  // usage and credits (owner, 2026-12-05); the exemption below is the signed-in account's own.
  const viewingOther = !!user?.isPlatformOwner && !!user.tenantSlug && orgSlug !== user.tenantSlug;

  // The platform owner and sub_exempt tenants are never billed (auth-client IsGatingExempt): every
  // feature is on, with no trial, plan or credit prompts.
  if (!viewingOther && (user?.isPlatformOwner || isSubscriptionExempt)) {
    return (
      <div className="space-y-6">
        <PageHeader icon={<CreditCard />} title="Plan and credits" description="Plan, usage and credits for this business." />
        <GlassPanel>
          {user?.isPlatformOwner ? (
            <p className="text-sm text-muted-foreground">
              You are signed in as the platform owner, whose account is never billed. To see or change a business&apos;s plan and credits, open it from{" "}
              <Link href="/platform/billing" className="font-medium text-primary hover:underline">platform billing</Link>.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">This business is not billed. Every MarketFlow feature is included.</p>
          )}
        </GlassPanel>
      </div>
    );
  }

  const s = sub.data;
  return (
    <div className="space-y-6">
      <PageHeader icon={<CreditCard />} title="Plan and credits" description="Your plan, what you have used this period, and prepaid credits." />
      {viewingOther && (
        <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          You are viewing /{orgSlug} as the platform owner. These are that business&apos;s plan, usage and credits; your own
          platform billing is in <Link href="/platform/billing" className="font-medium text-primary hover:underline">platform billing</Link>.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <UsageCard />
        <Link
          href={`/${orgSlug}/settings/invite`}
          className="flex flex-col justify-center gap-1 rounded-2xl border bg-card p-4 text-sm shadow-sm transition-colors hover:bg-muted/40"
        >
          <span className="font-medium">Invite a business, both get free AI credits</span>
          <span className="text-muted-foreground">Paid once, when the business you invite makes its first payment.</span>
        </Link>
      </div>

      {/* Plan, then This period, each the full width (owner, 2026-12-05: side by side left a tall
          empty space beside the short Plan card). */}
      <div className="space-y-4" data-testid="plan-and-period">
        <GlassPanel title="Plan">
          {sub.isLoading ? (
            <div className="h-20 animate-pulse rounded-xl bg-muted" />
          ) : sub.isError ? (
            <ErrorState message="Could not load your plan." onRetry={() => void sub.refetch()} />
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-2xl font-semibold">{s?.plan_name || s?.plan_code || "No plan"}</p>
                  {s?.status && <StatusBadge status={s.status.toLowerCase()} />}
                </div>
                <p className="text-sm text-muted-foreground">
                  {s?.status?.toUpperCase() === "TRIAL" && s.trial_ends_at
                    ? `Trial ends ${dateFmt.format(new Date(s.trial_ends_at))}.`
                    : s?.current_period_end
                      ? `This period ends ${dateFmt.format(new Date(s.current_period_end))}.`
                      : "No active subscription."}
                </p>
              </div>
              {/* Plan changes, add-ons, invoices and payment methods live on the subscriptions billing
                  page (owner, 2026-11-28); this page keeps only MarketFlow's usage and credits. */}
              <div className="space-y-1 sm:text-right">
                <a href={plansHref()} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {s?.plan_code ? "Manage plan and billing" : "Choose a plan"}
                </a>
                <p className="text-xs text-muted-foreground">Invoices, payment methods and add-ons are on the billing page too.</p>
              </div>
            </div>
          )}
        </GlassPanel>

        <GlassPanel title="This period" description={usage.data?.billingPeriod ? `${dateFmt.format(new Date(usage.data.billingPeriod.start))} to ${dateFmt.format(new Date(usage.data.billingPeriod.end))}` : undefined}>
          {usage.isLoading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-muted" />)}</div>
          ) : usage.isError ? (
            <ErrorState message="Could not load usage." onRetry={() => void usage.refetch()} />
          ) : (usage.data?.metrics ?? []).length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><BarChart3 className="size-4" /> Nothing used yet this period.</p>
          ) : (
            <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">{usage.data!.metrics.map((m) => <UsageRow key={m.key} m={m} />)}</ul>
          )}
        </GlassPanel>
      </div>

      <div>
        <h2 className="font-display text-lg font-semibold">Prepaid credits</h2>
        <p className="text-sm text-muted-foreground">Buy bundles with M-Pesa or card. Units are added as soon as the payment goes through.</p>
      </div>
      {buyError && <p role="alert" className="text-sm text-destructive">{buyError}</p>}
      <PurchaseIssuesNotice />
      {credits.isError && <ErrorState message="Could not load your credits." onRetry={() => void credits.refetch()} />}
      {credits.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="glass h-64 animate-pulse rounded-[1.25rem]" />)}
        </div>
      ) : (
        <CreditCardsGrid credits={credits.data ?? []} onBuy={buy} buying={buying} />
      )}

      <GlassPanel>
        <div className="flex gap-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" />
          <p className="text-muted-foreground">
            Ad budgets are paid on your own Meta, TikTok or Google ad account, at the platform&apos;s price. MarketFlow adds no fee to your ad spend; making the ads uses AI credits.
          </p>
        </div>
      </GlassPanel>

      {walletBalance > 0 && wallet.data && (
        <GlassPanel>
          <div className="flex gap-3 text-sm">
            <Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <p className="text-muted-foreground">
              You have {kes(walletBalance)} in your Codevertex wallet from an earlier top-up. MarketFlow no longer takes ad money through this wallet. Contact support if you would like it moved or refunded.
            </p>
          </div>
        </GlassPanel>
      )}
    </div>
  );
}
