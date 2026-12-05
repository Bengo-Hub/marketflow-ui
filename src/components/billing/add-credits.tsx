"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Coins, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { TreasuryPaymentModal } from "@bengo-hub/shared-ui-lib/payments";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui-kit";
import { useCredits } from "@/hooks/use-billing";
import { useSubscription } from "@/hooks/use-subscription";
import { apiErrorMessage } from "@/lib/api/errors";
import { billingApi, type CreditService, type CreditSnapshot } from "@/lib/api/billing";
import { confirmPurchase, rememberPendingPurchase, takePendingPurchase } from "@/lib/billing/confirm-purchase";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";
import { CreditCardsGrid, type CreditGroup } from "./credit-panels";

/**
 * The one Add credits flow (owner, 2026-12-05). Every button or notice that needs a refill opens
 * this dialog: the billing page, the buy credits badge, the credits ring and its card, the low
 * credits notice, the Studio quote and the marketing team console. It shows the same cards as the
 * billing page, takes the payment through Treasury, has subscriptions-api grant the bundle as soon
 * as Treasury reports it paid, then reloads the balance.
 *
 * The platform owner and subscription exempt businesses are never billed and get no buy prompts.
 * The platform owner viewing another business (top nav tenant picker) buys for that business.
 */

/** Whether the signed-in person may buy credits for the business in the URL. */
export function canBuyCredits(
  who: { isPlatformOwner?: boolean; ownSlug?: string | null; subscriptionExempt?: boolean },
  urlSlug: string | undefined,
): boolean {
  const viewingOther = !!who.isPlatformOwner && !!who.ownSlug && !!urlSlug && urlSlug !== who.ownSlug;
  if (viewingOther) return true;
  return !who.isPlatformOwner && !who.subscriptionExempt;
}

/** The card a prompt asks for: a WhatsApp category opens the WhatsApp card. */
export function creditGroupOf(service?: CreditService | string): CreditGroup {
  if (!service) return "ai_credits";
  if (service.startsWith("whatsapp")) return "whatsapp";
  return service === "sms" ? "sms" : "ai_credits";
}

interface AddCreditsApi {
  /** Opens the dialog on the given card (AI credits when left out). */
  open: (focus?: CreditGroup) => void;
  /** False for the platform owner on their own account and for exempt businesses. */
  canBuy: boolean;
  /** Starts a bundle purchase; the billing page uses this too. */
  buy: (snap: CreditSnapshot, code: string, price: number) => void;
  /** "service:code" of the bundle whose payment is starting. */
  buying: string | null;
  buyError: string;
}

const AddCreditsContext = createContext<AddCreditsApi | null>(null);

/**
 * The Add credits flow of the business in the URL. Outside the workspace shell (no provider) it
 * opens the billing page instead, so a prompt is never a dead button.
 */
export function useAddCredits(): AddCreditsApi {
  return useContext(AddCreditsContext) ?? FALLBACK;
}

const FALLBACK: AddCreditsApi = {
  open: () => {
    const slug = window.location.pathname.split("/").filter(Boolean)[0];
    if (slug && slug !== "platform") window.location.assign(`/${slug}/settings/billing`);
  },
  canBuy: true,
  buy: () => undefined,
  buying: null,
  buyError: "",
};

interface Pending {
  intentId: string;
  initiateUrl: string;
  amount: number;
  label: string;
}

/** Mounted once in the workspace shell ([orgSlug]/layout.tsx). */
export function AddCreditsProvider({ children }: { children: ReactNode }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const user = useAuthStore((s) => s.user);
  const { isPlatformOwner, isSubscriptionExempt } = useSubscription();
  const qc = useQueryClient();
  const canBuy = canBuyCredits({ isPlatformOwner, ownSlug: user?.tenantSlug, subscriptionExempt: isSubscriptionExempt }, orgSlug);

  const [focus, setFocus] = useState<CreditGroup | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [buyError, setBuyError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirming, setConfirming] = useState(false);

  const reload = useCallback(() => qc.invalidateQueries({ queryKey: ["billing", orgSlug] }), [qc, orgSlug]);

  /** Has subscriptions-api grant the paid bundle, then reloads plan, usage and credits. */
  const settle = useCallback(
    async (intentId: string, label: string) => {
      setConfirming(true);
      try {
        const outcome = await confirmPurchase(() => billingApi.confirmCreditPurchase(intentId));
        if (outcome === "granted") toast.success(`${label} added.`);
        else if (outcome === "pending") toast.message("Payment received. Your credits show here within a few minutes.");
        else toast.error("This payment did not buy credits. Contact support if you were charged.");
      } finally {
        setConfirming(false);
        await reload();
      }
    },
    [reload],
  );

  // Back from a card payment that left the page: confirm the purchase made before it.
  useEffect(() => {
    if (!orgSlug) return;
    const back = takePendingPurchase(orgSlug);
    if (back) void settle(back.intentId, back.label);
  }, [orgSlug, settle]);

  const buy = useCallback(
    async (snap: CreditSnapshot, code: string, price: number) => {
      setBuyError("");
      setBuying(`${snap.service}:${code}`);
      try {
        const back = `${window.location.origin}${window.location.pathname}`;
        const r = await billingApi.buyCredits(snap.service as CreditService, code, back);
        if (r.initiate_url && r.intent_id) {
          setFocus(null);
          setPending({ intentId: r.intent_id, initiateUrl: r.initiate_url, amount: price, label: snap.label });
        } else if (r.authorization_url) {
          if (r.intent_id) rememberPendingPurchase({ intentId: r.intent_id, slug: orgSlug, label: snap.label });
          window.location.assign(r.authorization_url);
        } else setBuyError("The payment could not start. Try again.");
      } catch (e) {
        setBuyError(apiErrorMessage(e, "The payment could not start. Try again."));
      } finally {
        setBuying(null);
      }
    },
    [orgSlug],
  );

  const api = useMemo<AddCreditsApi>(
    () => ({
      open: (f) => {
        if (!canBuy) return;
        setBuyError("");
        setFocus(f ?? "ai_credits");
      },
      canBuy,
      buy: (s, c, p) => void buy(s, c, p),
      buying,
      buyError,
    }),
    [canBuy, buy, buying, buyError],
  );

  return (
    <AddCreditsContext.Provider value={api}>
      {children}
      {focus && <AddCreditsDialog focus={focus} onClose={() => setFocus(null)} />}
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
            const p = pending;
            setPending(null);
            void settle(p.intentId, p.label);
          }}
          onPaymentFailed={() => setPending(null)}
        />
      )}
      {confirming && (
        <div role="status" className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-popover px-4 py-2 text-sm shadow-lg">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Adding your credits...
        </div>
      )}
    </AddCreditsContext.Provider>
  );
}

/** The dialog: the billing page's credit cards, with the card the prompt asked for ringed. */
function AddCreditsDialog({ focus, onClose }: { focus: CreditGroup; onClose: () => void }) {
  const credits = useCredits();
  const { buy, buying, buyError } = useAddCredits();
  const { orgSlug } = useParams<{ orgSlug: string }>();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Add credits</DialogTitle>
          <DialogDescription>
            Buy a bundle with M-Pesa or card. Units are added as soon as the payment goes through, and bundles never expire.
          </DialogDescription>
        </DialogHeader>
        {buyError && <p role="alert" className="text-sm text-destructive">{buyError}</p>}
        {credits.isError ? (
          <ErrorState message="Could not load your credits." onRetry={() => void credits.refetch()} />
        ) : credits.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="glass h-56 animate-pulse rounded-[1.25rem]" />)}
          </div>
        ) : (
          <CreditCardsGrid credits={credits.data ?? []} onBuy={buy} buying={buying} focus={focus} history={false} className="xl:grid-cols-3" />
        )}
        <Link href={`/${orgSlug}/settings/billing`} className="text-sm font-medium text-primary hover:underline" onClick={onClose}>
          See usage and history on the billing page
        </Link>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Add credits button. Renders nothing for people who are never billed. children replaces the
 * label; service picks the card the dialog opens on.
 */
export function AddCreditsButton({
  service,
  children,
  className,
  size = "sm",
  variant = "default",
}: {
  service?: CreditService | CreditGroup;
  children?: ReactNode;
  className?: string;
  size?: "sm" | "default";
  variant?: "default" | "outline" | "link" | "ghost";
}) {
  const { open, canBuy } = useAddCredits();
  if (!canBuy) return null;
  return (
    <Button type="button" size={size} variant={variant} className={cn(className)} onClick={() => open(creditGroupOf(service))}>
      {children ?? (
        <>
          <Coins aria-hidden /> Add credits
        </>
      )}
    </Button>
  );
}
