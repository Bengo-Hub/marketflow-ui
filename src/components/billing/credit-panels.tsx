"use client";

import { useState } from "react";
import { ChevronDown, CreditCard, Loader2, MessageCircle, Smartphone, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToneBadge } from "@/components/ui-kit";
import { useCreditHistory, usePurchaseIssues, useUsage } from "@/hooks/use-billing";
import { CreditsFigures, INCLUDED_METRIC, creditsRingState } from "./credits-state";
import { creditCards, kes, type CreditService, type CreditSnapshot } from "@/lib/api/billing";
import { cn } from "@/lib/utils";

/**
 * The prepaid credit cards (AI credits, WhatsApp, SMS) with their bundles and prices. The billing
 * page and the Add credits dialog both show these, so a bundle looks and costs the same wherever
 * it is bought (owner, 2026-12-05).
 */

const whenFmt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

export type CreditGroup = "ai_credits" | "whatsapp" | "sms";

const SERVICE_META: Record<string, { icon: React.ReactNode; blurb: string }> = {
  ai_credits: { icon: <Zap />, blurb: "Used when the assistant answers, writes posts or makes posters and videos. Bundles never expire." },
  whatsapp: { icon: <MessageCircle />, blurb: "Automatic follow-ups and messages to many people, sent on WhatsApp." },
  sms: { icon: <Smartphone />, blurb: "Automatic follow-ups and campaigns sent by SMS." },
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

/** Called with the card's snapshot, the bundle code and its price when a bundle is chosen. */
export type BuyBundle = (snap: CreditSnapshot, code: string, price: number) => void;

function cardClass(focused?: boolean) {
  return cn("glass flex flex-col rounded-[1.25rem] p-5", focused && "ring-2 ring-primary");
}

export function CreditPanel({ snap, onBuy, buying, focused, history = true }: {
  snap: CreditSnapshot;
  onBuy: BuyBundle;
  buying: string | null;
  focused?: boolean;
  /** The billing page lists recent activity; the dialog leaves it out. */
  history?: boolean;
}) {
  const meta = SERVICE_META[snap.service] ?? { icon: <CreditCard />, blurb: "" };
  const balance = snap.unlimited ? "Unlimited" : (snap.bundle_balance + snap.quota_balance).toLocaleString();
  const low = !snap.exempt && !snap.unlimited && snap.bundle_balance + snap.quota_balance <= 0;

  return (
    <section className={cardClass(focused)}>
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
          {history && snap.service === "ai_credits" && !snap.unlimited ? (
            <AiCreditsFigures snap={snap} />
          ) : (
            <div className="mt-4">
              <p className={cn("font-display text-3xl font-semibold tabular", low && "text-destructive")}>{balance}</p>
              <p className="text-xs text-muted-foreground">
                {snap.quota_balance > 0 ? `${snap.bundle_balance.toLocaleString()} from bundles, ${snap.quota_balance.toLocaleString()} included (plan or trial), used first` : "left to use"}
              </p>
            </div>
          )}
          {!snap.covered && snap.reason && <p className="mt-2 text-sm text-warning">{REASON_TEXT[snap.reason] ?? "Not available for this account yet."}</p>}
          {(snap.owed_units ?? 0) > 0 && !(history && snap.service === "ai_credits" && !snap.unlimited) && (
            <p role="note" className="mt-2 text-sm text-warning">
              {(snap.owed_units ?? 0).toLocaleString()} owed for work already delivered. Your next bundle pays it first.
            </p>
          )}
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
                  <Button
                    key={b.code}
                    variant="outline"
                    className="h-auto flex-col gap-0.5 py-3"
                    disabled={buying !== null}
                    aria-label={`Buy ${b.units.toLocaleString()} ${snap.label} for ${kes(b.price_kes)}`}
                    onClick={() => onBuy(snap, b.code, b.price_kes)}
                  >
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

      {history && <CreditHistory service={snap.service as CreditService} />}
    </section>
  );
}

/**
 * The billing page's AI credits figures: the same left, used this month and plan line as the
 * avatar ring's card (credits-state.tsx), with where the credits left come from.
 */
function AiCreditsFigures({ snap }: { snap: CreditSnapshot }) {
  const usage = useUsage();
  const state = creditsRingState(snap, usage.data?.metrics.find((m) => m.key === INCLUDED_METRIC));
  if (!state) return null;
  return (
    <div className="mt-4 rounded-xl border bg-muted/30 p-3 text-sm">
      <CreditsFigures state={state} />
      {snap.quota_balance > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          {snap.bundle_balance.toLocaleString()} left from bundles and {snap.quota_balance.toLocaleString()} from your plan or trial, which is used first.
        </p>
      )}
    </div>
  );
}

/** Recent activity: CREDIT_HISTORY_PAGE rows at a time in a scrolling list, with Show more for the next page. */
export function CreditHistory({ service }: { service: CreditService }) {
  const [open, setOpen] = useState(false);
  const history = useCreditHistory(service, open);
  const rows = history.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <>
      <button type="button" className="mt-4 flex items-center gap-1 self-start text-sm font-medium text-primary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Recent activity <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-2">
          {history.isLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-muted" />
          ) : history.isError ? (
            <p className="text-sm text-destructive">Could not load the activity.</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <>
              <ul aria-label="Recent activity" className="max-h-80 divide-y divide-border overflow-y-auto pr-1 text-sm">
                {rows.map((t) => (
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
              {history.hasNextPage && (
                <Button variant="ghost" size="sm" className="mt-2 w-full" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>
                  {history.isFetchingNextPage ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Show more
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

/**
 * A channel switched off at platform level until its provider is fully set up (SMS, owner
 * 2026-12-04): greyed, with no bundles to buy, so nobody pays for messages that cannot be sent.
 * subscriptions-api refuses the purchase too.
 */
export function UnavailablePanel({ snap }: { snap: CreditSnapshot }) {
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
 * balance; they are shown on one card. A bundle of the chosen category is bought here through the
 * same Treasury payment as AI credits (owner, 2026-12-05), and subscriptions-api grants it to that
 * category's wallet.
 */
export function WhatsAppPanel({ snaps, focused, onBuy, buying }: {
  snaps: CreditSnapshot[];
  focused?: boolean;
  onBuy: BuyBundle;
  buying: string | null;
}) {
  const buyable = snaps.filter((s) => s.available !== false && s.bundles.length > 0);
  const [pick, setPick] = useState<string>(
    () => (buyable.find((s) => s.service === "whatsapp_utility") ?? buyable[0])?.service ?? "",
  );
  const chosen = buyable.find((s) => s.service === pick) ?? buyable[0];
  const exempt = snaps.every((s) => s.exempt);
  const active = snaps.some((s) => s.covered);
  const available = snaps.some((s) => s.available !== false);
  const total = snaps.reduce((n, s) => n + s.bundle_balance + s.quota_balance, 0);
  const unlimited = snaps.some((s) => s.unlimited);
  if (!available) return <UnavailablePanel snap={{ ...snaps[0], service: "whatsapp", label: "WhatsApp" }} />;
  return (
    <section className={cardClass(focused)}>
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
          {chosen && (
            <div className="mt-4 space-y-2">
              <label className="block text-xs font-medium text-muted-foreground" htmlFor="whatsapp-credit-kind">
                Buy messages for
              </label>
              <select
                id="whatsapp-credit-kind"
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={chosen.service}
                onChange={(e) => setPick(e.target.value)}
              >
                {buyable.map((s) => (
                  <option key={s.service} value={s.service}>
                    {(s.name || s.label) + ` (${kes(s.unit_price_kes)} a message)`}
                  </option>
                ))}
              </select>
              {chosen.explainer && <p className="text-xs text-muted-foreground">{chosen.explainer}</p>}
              {snaps.some((s) => s.starting_units) && (
                <p className="text-xs text-muted-foreground">
                  Your bundle also tops up any kind that has run low. When a kind runs out, its messages use credits from the others.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                {chosen.bundles.map((b) => {
                  const key = `${chosen.service}:${b.code}`;
                  return (
                    <Button
                      key={b.code}
                      variant="outline"
                      className="h-auto flex-col gap-0.5 py-3"
                      disabled={buying !== null}
                      aria-label={`Buy ${b.units.toLocaleString()} ${chosen.name || chosen.label} messages for ${kes(b.price_kes)}`}
                      onClick={() => onBuy(chosen, b.code, b.price_kes)}
                    >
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
            </div>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Paid purchases whose credits are not in yet. subscriptions-api retries the grant on its own for
 * about 5 to 11 hours, then marks it failed and alerts the platform admins. The notice says support
 * knows only when every failed purchase's alert was recorded as sent (support_alerted); otherwise it
 * asks the tenant to contact support with the payment reference.
 */
export function PurchaseIssuesNotice() {
  const issues = usePurchaseIssues();
  const list = issues.data ?? [];
  if (list.length === 0) return null;
  const failedList = list.filter((i) => i.status === "failed");
  const failed = failedList.length;
  const untold = failedList.filter((i) => !i.support_alerted).map((i) => i.intent_id);
  const next = untold.length === 0
    ? "Support has been alerted and will add them"
    : `Please contact support with payment reference ${untold.join(", ")}`;
  return (
    <p role="status" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
      {failed > 0
        ? `${failed === 1 ? "A payment" : `${failed} payments`} for credits went through but the credits could not be added. ${next}; you do not need to pay again.`
        : `${list.length === 1 ? "A payment" : `${list.length} payments`} for credits went through and the credits are being added. They show here as soon as they are in; you do not need to pay again.`}
    </p>
  );
}

/**
 * The cards in their fixed order: AI credits, then WhatsApp (its categories on one card), then SMS.
 * A channel switched off at platform level (SMS until its provider is set up) is shown greyed with
 * nothing to buy. focus rings the card a prompt asked for.
 */
export function CreditCardsGrid({ credits, onBuy, buying, focus, history = true, className }: {
  credits: CreditSnapshot[];
  onBuy: BuyBundle;
  buying: string | null;
  focus?: CreditGroup;
  history?: boolean;
  className?: string;
}) {
  const { ai, whatsapp, sms, smsAvailable } = creditCards(credits);
  return (
    <div className={cn("grid gap-4 md:grid-cols-2 xl:grid-cols-3", className)}>
      {ai && <CreditPanel snap={ai} onBuy={onBuy} buying={buying} focused={focus === "ai_credits"} history={history} />}
      {whatsapp.length > 0 && <WhatsAppPanel snaps={whatsapp} focused={focus === "whatsapp"} onBuy={onBuy} buying={buying} />}
      {sms && (smsAvailable ? <CreditPanel snap={sms} onBuy={onBuy} buying={buying} focused={focus === "sms"} history={history} /> : <UnavailablePanel snap={sms} />)}
    </div>
  );
}
