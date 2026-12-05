"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, ChevronDown, CreditCard, Info, Loader2, MessageCircle, Smartphone, Wallet, Zap } from "lucide-react";
import { TreasuryPaymentModal } from "@bengo-hub/shared-ui-lib/payments";
import { Button, buttonVariants } from "@/components/ui/button";
import { ErrorState, GlassPanel, PageHeader, StatusBadge, ToneBadge } from "@/components/ui-kit";
import { useCreditHistory, useCredits, useLegacyWallet, useTenantSubscription, useUsage } from "@/hooks/use-billing";
import { apiErrorMessage } from "@/lib/api/errors";
import { billingApi, creditCards, kes, type CreditService, type CreditSnapshot, type UsageMetric } from "@/lib/api/billing";
import { plansHref } from "@/lib/onboarding/quick-start";
import { BILLING_URL } from "@/lib/urls";
import { cn } from "@/lib/utils";
import { UsageCard } from "@/components/billing/usage-card";
import { useAuthStore } from "@/store/auth-store";
import { useSubscription } from "@/hooks/use-subscription";

const dateFmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" });
const whenFmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

const SERVICE_META: Record<string, { icon: React.ReactNode; blurb: string }> = {
  ai_credits: { icon: <Zap />, blurb: "Used when the assistant answers, writes posts or makes posters and videos. Bundles never expire." },
  whatsapp: { icon: <MessageCircle />, blurb: "Follow-up sequences and broadcasts sent on WhatsApp." },
  sms: { icon: <Smartphone />, blurb: "Follow-up sequences and campaigns sent by SMS." },
};

const REASON_TEXT: Record<string, string> = {
  no_subscription: "Subscribe to a plan first, then buy a bundle.",
  service_not_activated: "Not switched on yet. Your first bundle switches it on.",
};

const ACTION_LABEL: Record<string, string> = {
  topup: "Bundle bought",
  grant: "Added to your account",
  deduction: "Used",
  refund: "Returned",
  adjustment: "Adjustment",
  overage: "Sent beyond your bundles",
};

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

function CreditPanel({ snap, onBuy, buying }: { snap: CreditSnapshot; onBuy: (s: CreditSnapshot, code: string, price: number) => void; buying: string | null }) {
  const [open, setOpen] = useState(false);
  const history = useCreditHistory(snap.service as CreditService, open);
  const meta = SERVICE_META[snap.service] ?? { icon: <CreditCard />, blurb: "" };
  const balance = snap.unlimited ? "Unlimited" : (snap.bundle_balance + snap.quota_balance).toLocaleString();
  const low = !snap.exempt && !snap.unlimited && snap.bundle_balance + snap.quota_balance <= 0;

  return (
    <section className="glass flex flex-col rounded-[1.25rem] p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary [&>svg]:size-5">{meta.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold">{snap.label}</h2>
            {snap.exempt ? <ToneBadge tone="info">Included</ToneBadge> : snap.covered ? <ToneBadge tone="success">Active</ToneBadge> : <ToneBadge tone="warning">Not active</ToneBadge>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{meta.blurb}</p>
        </div>
      </div>

      {snap.exempt ? (
        <p className="mt-4 text-sm text-muted-foreground">This account is never billed for {snap.label.toLowerCase()}.</p>
      ) : (
        <>
          <div className="mt-4">
            <p className={cn("font-display text-3xl font-semibold tabular", low && "text-destructive")}>{balance}</p>
            <p className="text-xs text-muted-foreground">
              {snap.quota_balance > 0 ? `${snap.bundle_balance.toLocaleString()} from bundles, ${snap.quota_balance.toLocaleString()} included (plan or trial), used first` : "left to use"}
            </p>
          </div>
          {!snap.covered && snap.reason && <p className="mt-2 text-sm text-warning">{REASON_TEXT[snap.reason] ?? "Not available for this account yet."}</p>}
          {snap.overage_pending_kes > 0 && (
            <p className="mt-2 text-sm">
              {kes(snap.overage_pending_kes)} owed for messages sent beyond your bundles; sending pauses at {kes(snap.overage_cap_kes)}.
            </p>
          )}
          {snap.bundles.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {snap.bundles.map((b) => {
                const key = `${snap.service}:${b.code}`;
                return (
                  <Button key={b.code} variant="outline" className="h-auto flex-col gap-0.5 py-3" disabled={buying !== null} onClick={() => onBuy(snap, b.code, b.price_kes)}>
                    {buying === key ? <Loader2 className="animate-spin" /> : (
                      <>
                        <span className="font-display text-base font-semibold tabular">{b.units.toLocaleString()}</span>
                        <span className="text-xs text-muted-foreground tabular">{kes(b.price_kes)}</span>
                      </>
                    )}
                  </Button>
                );
              })}
            </div>
          )}
        </>
      )}

      <button type="button" className="mt-4 flex items-center gap-1 self-start text-sm font-medium text-primary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Recent activity <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-2">
          {history.isLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-muted" />
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {history.data!.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate">
                      {t.description || ACTION_LABEL[t.action] || t.action}
                      {t.wallet === "plan" && <span className="text-muted-foreground">, plan credits</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{whenFmt.format(new Date(t.created_at))}</p>
                  </div>
                  <span className={cn("shrink-0 font-medium tabular", t.tokens > 0 && "text-success")}>{t.tokens > 0 ? "+" : ""}{t.tokens.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A channel switched off at platform level until its provider is fully set up (SMS, owner
 * 2026-12-04): greyed, with no bundles to buy, so nobody pays for messages that cannot be sent.
 * subscriptions-api refuses the purchase too.
 */
function UnavailablePanel({ snap }: { snap: CreditSnapshot }) {
  const meta = SERVICE_META[snap.service] ?? { icon: <CreditCard />, blurb: "" };
  return (
    <section className="glass flex flex-col rounded-[1.25rem] p-5 opacity-60" aria-disabled="true">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground [&>svg]:size-5">{meta.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold">{snap.label}</h2>
            <ToneBadge tone="neutral">Not available yet</ToneBadge>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{meta.blurb}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">
        {snap.label} is not switched on yet. Bundles can be bought here once it is. Until then, follow-ups go out on WhatsApp and email.
      </p>
    </section>
  );
}

/**
 * WhatsApp is sold in categories (promotions, updates, login codes, replies), each with its own
 * balance; they are shown on one card. Bundles are bought on the subscriptions billing page, which
 * splits one payment across the categories.
 */
function WhatsAppPanel({ snaps }: { snaps: CreditSnapshot[] }) {
  const exempt = snaps.every((s) => s.exempt);
  const active = snaps.some((s) => s.covered);
  const available = snaps.some((s) => s.available !== false);
  const total = snaps.reduce((n, s) => n + s.bundle_balance + s.quota_balance, 0);
  const unlimited = snaps.some((s) => s.unlimited);
  if (!available) return <UnavailablePanel snap={{ ...snaps[0], service: "whatsapp", label: "WhatsApp" }} />;
  return (
    <section className="glass flex flex-col rounded-[1.25rem] p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary [&>svg]:size-5">{SERVICE_META.whatsapp.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold">WhatsApp</h2>
            {exempt ? <ToneBadge tone="info">Included</ToneBadge> : active ? <ToneBadge tone="success">Active</ToneBadge> : <ToneBadge tone="warning">Not active</ToneBadge>}
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">{SERVICE_META.whatsapp.blurb}</p>
        </div>
      </div>
      {exempt ? (
        <p className="mt-4 text-sm text-muted-foreground">This account is never billed for WhatsApp.</p>
      ) : (
        <>
          <div className="mt-4">
            <p className={cn("font-display text-3xl font-semibold tabular", !unlimited && total <= 0 && "text-destructive")}>
              {unlimited ? "Unlimited" : total.toLocaleString()}
            </p>
            <p className="text-xs text-muted-foreground">messages left</p>
          </div>
          <ul className="mt-3 space-y-1 text-sm">
            {snaps.map((s) => (
              <li key={s.service} className="flex justify-between gap-3">
                <span className="truncate text-muted-foreground">{s.name || s.label}</span>
                <span className="shrink-0 tabular">{(s.bundle_balance + s.quota_balance).toLocaleString()}</span>
              </li>
            ))}
          </ul>
          <a href={BILLING_URL} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4 self-start")}>
            Buy WhatsApp messages
          </a>
        </>
      )}
    </section>
  );
}

export default function BillingPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const user = useAuthStore((s) => s.user);
  const { isSubscriptionExempt } = useSubscription();
  const qc = useQueryClient();
  const sub = useTenantSubscription();
  const usage = useUsage();
  const credits = useCredits();
  const wallet = useLegacyWallet();
  const [buying, setBuying] = useState<string | null>(null);
  const [buyError, setBuyError] = useState("");
  const [pending, setPending] = useState<{ intentId: string; initiateUrl: string; amount: number; label: string } | null>(null);

  // AI credits, then WhatsApp (its categories on one card), then SMS. A channel switched off at
  // platform level (SMS until its provider is set up) is shown greyed with nothing to buy.
  const { ai, whatsapp, sms, smsAvailable } = creditCards(credits.data ?? []);
  const walletBalance = Number(wallet.data?.balance ?? 0);

  const buy = async (snap: CreditSnapshot, code: string, price: number) => {
    setBuyError("");
    setBuying(`${snap.service}:${code}`);
    try {
      const r = await billingApi.buyCredits(snap.service as CreditService, code, `${window.location.origin}/${orgSlug}/settings/billing?paid=1`);
      if (r.initiate_url && r.intent_id) setPending({ intentId: r.intent_id, initiateUrl: r.initiate_url, amount: price, label: snap.label });
      else if (r.authorization_url) window.location.assign(r.authorization_url);
      else setBuyError("The payment could not start. Try again.");
    } catch (e) {
      setBuyError(apiErrorMessage(e, "The payment could not start. Try again."));
    } finally {
      setBuying(null);
    }
  };

  // The platform owner viewing another business (picked in the top nav) sees that business's plan,
  // usage and credits (owner, 2026-12-05); the exemption below is the signed-in account's own.
  const viewingOther = !!user?.isPlatformOwner && !!user.tenantSlug && orgSlug !== user.tenantSlug;

  // The platform owner and sub_exempt tenants are never billed (auth-client IsGatingExempt): every
  // feature is on, with no trial, plan or credit prompts.
  if (!viewingOther && (user?.isPlatformOwner || isSubscriptionExempt)) {
    return (
      <div className="space-y-6">
        <PageHeader icon={<CreditCard />} title="Billing" description="Plan, usage and credits for this business." />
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
      {pending && (
        <TreasuryPaymentModal
          open
          onOpenChange={(o) => !o && setPending(null)}
          paymentIntentId={pending.intentId}
          initiateUrl={pending.initiateUrl}
          tenantSlug={orgSlug}
          amount={pending.amount}
          currency="KES"
          description={`${pending.label} bundle`}
          referenceType="credit_purchase"
          customerEmail={user?.email}
          onPaymentConfirmed={() => {
            setPending(null);
            void qc.invalidateQueries({ queryKey: ["billing", orgSlug] });
          }}
          onPaymentFailed={() => setPending(null)}
        />
      )}

      <PageHeader icon={<CreditCard />} title="Billing" description="Your plan, what you have used this period, and prepaid credits." />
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <GlassPanel title="Plan">
          {sub.isLoading ? (
            <div className="h-20 animate-pulse rounded-xl bg-muted" />
          ) : sub.isError ? (
            <ErrorState message="Could not load your plan." onRetry={() => void sub.refetch()} />
          ) : (
            <div className="space-y-3">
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
              {/* Plan changes, add-ons, invoices and payment methods live on the subscriptions billing
                  page (owner, 2026-11-28); this page keeps only MarketFlow's usage and credits. */}
              <a href={plansHref()} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                {s?.plan_code ? "Manage plan and billing" : "Choose a plan"}
              </a>
              <p className="text-xs text-muted-foreground">Invoices, payment methods and add-ons are on the billing page too.</p>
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
            <ul className="space-y-4">{usage.data!.metrics.map((m) => <UsageRow key={m.key} m={m} />)}</ul>
          )}
        </GlassPanel>
      </div>

      <div>
        <h2 className="font-display text-lg font-semibold">Prepaid credits</h2>
        <p className="text-sm text-muted-foreground">Buy bundles with M-Pesa or card. Units are added as soon as the payment goes through.</p>
      </div>
      {buyError && <p role="alert" className="text-sm text-destructive">{buyError}</p>}
      {credits.isError && <ErrorState message="Could not load your credits." onRetry={() => void credits.refetch()} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {credits.isLoading
          ? [0, 1, 2].map((i) => <div key={i} className="glass h-64 animate-pulse rounded-[1.25rem]" />)
          : (
            <>
              {ai && <CreditPanel snap={ai} onBuy={buy} buying={buying} />}
              {whatsapp.length > 0 && <WhatsAppPanel snaps={whatsapp} />}
              {sms && (smsAvailable ? <CreditPanel snap={sms} onBuy={buy} buying={buying} /> : <UnavailablePanel snap={sms} />)}
            </>
          )}
      </div>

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
