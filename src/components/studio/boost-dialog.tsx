"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CapsuleTabs, Field, ToneBadge } from "@/components/ui-kit";
import { toast } from "sonner";
import { useAdAccounts, useAdQuote, useBoost, useBoostAction, useBoostAudience, useBoostOtp, useBoostPreset, useBoostReview, useLaunchBoost } from "@/hooks/use-ads";
import { useAdminLocked, useIsRestricted } from "@/hooks/use-access";
import { BuyCreditsBadge, useAiCreditsOut } from "@/components/billing/buy-credits-badge";
import { useTenantCurrency } from "@/hooks/use-tenant-profile";
import { MoneyInput } from "@bengo-hub/shared-ui-lib/payments";
import { formatMoneyText } from "@/lib/money";
import { useDebouncedValue } from "@bengo-hub/shared-ui-lib/search";
import { usePublishAccounts } from "@/hooks/use-publishing";
import { useBoostRetry } from "@/hooks/use-campaigns";
import { AdText } from "@/components/campaigns/ad-text";
import { ChangeGoal } from "@/components/campaigns/change-goal";
import { ChangeText } from "@/components/campaigns/change-text";
import { RemedySteps } from "@/components/campaigns/remedy";
import {
  AD_TEXT_LIMIT,
  adsApi,
  liveShortfall,
  toPay,
  MAX_OTP_TRIES,
  metaBillingURL,
  noVerifiedPhone,
  otpRejected,
  otpRequired,
  STAGE_LABEL,
  timeAgo,
  type AdInterest,
  type BoostInput,
  type BoostTip,
  type BudgetMode,
  type GeoCity,
  type Objective,
} from "@/lib/api/ads";
import { apiErrorMessage } from "@/lib/api/errors";
import { ACCOUNTS_URL } from "@/lib/urls";
import { AUDIENCE_PRESETS, audienceFor } from "@/lib/studio/audience-presets";
import { AdGoal } from "./ad-goal";
import { BoostArea, areaText, type BoostAreaMode } from "./boost-area";
import { BoostInterests } from "./boost-interests";

// Boost amounts in prose carry the currency code: "KES 3,000" (shared-ui-lib's formatter).
const money = (n: number, cur: string) => formatMoneyText(n, cur);

/** What to say after a wrong code: the API's reason when it is readable, then what is left. */
export function codeErrorText(apiText: string, left: number): string {
  // A bare error code ("invalid_otp") is not worth showing to the owner.
  const reason = apiText && !/^[a-z0-9_]+$/.test(apiText) ? apiText : "That code did not work.";
  const end = /[.!?]$/.test(reason) ? "" : ".";
  if (left <= 0) return `${reason}${end} Ask for a new code to try again.`;
  return `${reason}${end} You can try ${left} more ${left === 1 ? "time" : "times"}.`;
}

function expiryHint(at: string): string | undefined {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return undefined;
  return `The code works until ${d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" })}.`;
}

/**
 * Boost an approved video on the business's own Meta ad account. The budget is paid to Meta by
 * the business (Meta's own payment step, including M-Pesa on KES accounts); MarketFlow charges
 * only launch credits. The ad is created paused and goes live after Meta's review and once the
 * budget is in place.
 */
export function BoostDialog({
  open,
  onOpenChange,
  assetId,
  versionId,
  defaultText,
  defaultLink,
  otherVideos = [],
  hooks = [],
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  assetId: string;
  /** The video's version; its boost settings (budget, days, goal, link, privacy policy) are preset. */
  versionId?: string;
  /** Other approved videos of the brief; up to two can run beside this one (budget optimiser). */
  otherVideos?: { assetId: string; label: string }[];
  /** The video's hook variants (script.hooks); two or more can be tested in one dynamic ad. */
  hooks?: string[];
  defaultText?: string;
  /** The ad's lead page with UTM tags; the "Website visits" goal starts with it. */
  defaultLink?: string;
}) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  // Creating a new ad account is an admin's, and not part of the app reviewer's boost flow.
  const restricted = useIsRestricted();
  const locked = useAdminLocked();
  const accounts = useAdAccounts(open);
  const pages = usePublishAccounts(open);
  const fbPages = useMemo(() => (pages.data ?? []).filter((p) => p.platform === "facebook"), [pages.data]);
  const [account, setAccount] = useState("");
  const [page, setPage] = useState("");
  // The business's own boost settings, the ones a WhatsApp boost uses; anything typed here wins.
  const preset = useBoostPreset(versionId, open);
  const p = preset.data;
  const [budgetTyped, setBudget] = useState<number | null>(null);
  const [daysTyped, setDays] = useState<number | null>(null);
  const [objectivePicked, setObjective] = useState<Objective | null>(null);
  const [messageTyped, setMessage] = useState<string | null>(null);
  const [linkTyped, setLink] = useState<string | null>(null);
  const [privacyTyped, setPrivacy] = useState<string | null>(null);
  // The headline under the video: the one written for this ad until the owner types; emptied, it is
  // written at launch.
  const [headlineTyped, setHeadline] = useState<string | null>(null);
  const headline = headlineTyped ?? "";
  // "Total for the dates" (a lifetime budget) or "Per day" (owner, 2026-12-08). Per day may run
  // with no end date, which the owner confirms.
  const [budgetMode, setBudgetMode] = useState<BudgetMode>("total");
  const [noEndDate, setNoEndDate] = useState(false);
  const [confirmNoEnd, setConfirmNoEnd] = useState(false);
  const days = daysTyped ?? p?.days ?? 7;
  // Leads is chosen from the start (owner, 2026-12-28); the business's own setting wins, and Sales
  // stands in while Meta would refuse a form (goal_note).
  const objective = objectivePicked ?? p?.objective ?? "leads";
  const message = messageTyped ?? (p?.message || defaultText || "");
  const link = linkTyped ?? (p?.link || defaultLink || "");
  const privacy = privacyTyped ?? p?.privacy_url ?? "";
  const [extras, setExtras] = useState<string[]>([]);
  const [audience, setAudience] = useState<string>("ke-all");
  // Where it shows: the business's own town and a radius from the start; the whole country only when
  // no town is known.
  const [areaPicked, setArea] = useState<BoostAreaMode | null>(null);
  const [placesPicked, setPlaces] = useState<GeoCity[] | null>(null);
  const places = placesPicked ?? p?.cities ?? [];
  const near = (areaPicked ?? (places.length || p?.place ? "near" : "country")) === "near";
  const cities = near ? places : [];
  // An applied tip can raise the age floor for a lead form.
  const [ageMin, setAgeMin] = useState<number | null>(null);
  const toggleExtra = (id: string) =>
    setExtras((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < 2 ? [...cur, id] : cur));
  const [error, setError] = useState<string | null>(null);
  const [boostID, setBoostID] = useState<string | null>(null);

  const acct = account || accounts.data?.find((a) => a.active)?.connected_account_id || "";
  // Meta ends a login after a password change or a security check: its accounts then stay grey until
  // Meta is connected again.
  const loginEnded = (accounts.data ?? []).filter((a) => a.reconnect);
  // Facebook refused the last change to this account until its owner confirms who they are. Only the
  // next change shows whether they have, so this warns and does not block.
  const heldAccount = accounts.data?.find((a) => a.connected_account_id === acct && a.hold);
  const hold = heldAccount?.hold;
  // The interests the audience starts from, found for this ad; the owner can remove some.
  const signals = useBoostAudience(versionId, acct, open);
  const [interestsPicked, setInterests] = useState<AdInterest[] | null>(null);
  const interests = signals.data?.applies ? (interestsPicked ?? signals.data.interests) : null;
  const pg = page || fbPages.find((x) => x.id === p?.page_connected_id)?.id || fbPages[0]?.id || "";
  // The default is in the chosen account's own currency; without a rate the owner types an amount.
  const budget = budgetTyped ?? p?.budgets[acct] ?? 0;
  const debBudget = useDebouncedValue(budget, 400);
  const daily = budgetMode === "daily";
  const openEnded = daily && noEndDate;
  const quote = useAdQuote(acct, debBudget, days, budgetMode, openEnded);
  // The review and its budget tip count the total for the days.
  const totalForDays = daily ? budget * days : budget;
  const launch = useLaunchBoost();
  const boost = useBoost(boostID);
  const paid = useBoostAction(adsApi.paid, "Thanks, we will start once Meta confirms", "Could not update the boost");
  const qc = useQueryClient();
  const createKES = useMutation({
    mutationFn: () => adsApi.createKES({ page_connected_id: pg || undefined }),
    onSuccess: (a) => {
      setAccount(a.connected_account_id);
      void qc.invalidateQueries({ queryKey: ["ad-accounts"] });
    },
    onError: (e) => setError(apiErrorMessage(e, "Could not create the KES ad account")),
  });
  // M-Pesa on Meta is offered only on KES accounts.
  const hasKES = (accounts.data ?? []).some((a) => a.active && a.currency === "KES");
  // The budget is in the chosen ad account's currency (Meta bills it there).
  const tenantCurrency = useTenantCurrency();
  const budgetCurrency = accounts.data?.find((a) => a.connected_account_id === acct)?.currency || tenantCurrency;
  // The boost review (owner, 2026-12-08): tips with their fix for where it shows, the budget, the age and the text above the fold.
  const reviewInput = useDebouncedValue(
    acct && budget > 0
      ? { ad_account_id: acct, objective, countries: audienceFor(audience).countries, cities: cities.length ? cities : undefined,
          age_min: ageMin ?? audienceFor(audience).age_min, days, budget: totalForDays, currency: budgetCurrency, message: message.trim(),
          headline: headline.trim() || undefined, asset_id: assetId }
      : null,
    600,
  );
  const review = useBoostReview(reviewInput);
  // The headline the review wrote goes straight into the form while the owner has typed none.
  const written = review.data?.find((t) => t.code === "headline")?.apply?.headline;
  if (headlineTyped === null && written) setHeadline(written);
  const applyTip = (t: BoostTip) => {
    if (t.apply?.cities) {
      setPlaces(t.apply.cities);
      setArea("near");
    }
    // The budget tip is a total for the days; per day it is that total spread over them.
    if (typeof t.apply?.budget === "number") setBudget(daily ? Math.ceil(t.apply.budget / Math.max(1, days)) : t.apply.budget);
    if (typeof t.apply?.age_min === "number") setAgeMin(t.apply.age_min);
    if (typeof t.apply?.headline === "string") setHeadline(t.apply.headline);
  };

  // A boost at or above the business's limit needs a code sent to the owner's WhatsApp. The body
  // is kept as first sent, so the code confirms exactly that boost.
  const sendOtp = useBoostOtp();
  const [otp, setOtp] = useState<{ body: BoostInput; id: string; to: string; expiresAt: string; limit: number } | null>(null);
  const [code, setCode] = useState("");
  const [tries, setTries] = useState(0);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [needsPhone, setNeedsPhone] = useState(false);

  const q = quote.data;
  // Test my hooks and videos (Meta dynamic creative): a website ad only, when the plan, the
  // platform switch and a Meta pixel allow it (the quote says so), with 2 or more hooks or videos.
  const [dynamicPicked, setDynamic] = useState(false);
  const hookCount = new Set(hooks.map((h) => h.trim().toLowerCase()).filter(Boolean)).size;
  const canDynamic = !!q?.dynamic_creative && objective === "traffic" && (hookCount >= 2 || 1 + extras.length >= 2);
  const dynamic = canDynamic && dynamicPicked;
  // A launch that costs credits cannot start at 0 credits (the api answers 402 credits_exhausted).
  const credits = useAiCreditsOut();
  const noCredits = !!q && q.launch_credits > 0 && credits.out;
  // No end date means no ceiling on Meta's side: the owner ticks the confirmation first.
  // "Near my places" with no place would quietly go to the whole country, so it waits for one.
  const noPlace = near && places.length === 0;
  const blocked = !q || (q.blockers?.length ?? 0) > 0 || noCredits || (openEnded && !confirmNoEnd) || noPlace;

  const requestCode = (body: BoostInput, limit: number) => {
    setOtpError(null);
    sendOtp.mutate(body, {
      onSuccess: (o) => {
        setOtp({ body, id: o.otp_id, to: o.to_masked, expiresAt: o.expires_at, limit });
        setCode("");
        setTries(0);
        toast.success(`We sent a code to your WhatsApp ${o.to_masked}`);
      },
      onError: (e) => {
        if (noVerifiedPhone(e)) {
          setOtp(null);
          setNeedsPhone(true);
          setError(
            `${limit > 0 ? `Boosts of ${money(limit, "KES")} or more` : "This boost"} need a code sent to your WhatsApp, and your account has no verified WhatsApp number yet. Add one in your account settings, then launch again.`,
          );
          return;
        }
        const msg = apiErrorMessage(e, "We could not send the code. Please try again.");
        if (otp) setOtpError(msg);
        else setError(msg);
      },
    });
  };

  const submit = () => {
    setError(null);
    setNeedsPhone(false);
    const body: BoostInput = {
      ad_account_connected_id: acct, budget, days, page_connected_id: pg, asset_id: assetId, objective, message: message.trim(), link: link || undefined,
      privacy_url: objective === "leads" ? privacy.trim() : undefined, extra_asset_ids: extras.length ? extras : undefined, ...audienceFor(audience),
      ...(headline.trim() ? { headline: headline.trim() } : {}),
      ...(daily ? { budget_mode: "daily" as const, no_end_date: noEndDate, confirm_no_end: noEndDate && confirmNoEnd } : {}),
      ...(ageMin ? { age_min: ageMin } : {}),
      ...(cities.length ? { cities } : {}),
      ...(interests ? { interests } : {}),
      ...(dynamic ? { dynamic: true } : {}),
    };
    launch.mutate(body, {
      onSuccess: (b) => setBoostID(b.id),
      onError: (e) => {
        const limit = otpRequired(e);
        if (limit !== null) requestCode(body, limit);
        else setError(apiErrorMessage(e, "Could not start the boost"));
      },
    });
  };

  const confirmCode = () => {
    if (!otp) return;
    setOtpError(null);
    launch.mutate(
      { ...otp.body, otp_id: otp.id, otp_code: code },
      {
        onSuccess: (b) => {
          setOtp(null);
          setBoostID(b.id);
        },
        onError: (e) => {
          if (otpRejected(e)) {
            const used = tries + 1;
            setTries(used);
            setCode("");
            setOtpError(codeErrorText(apiErrorMessage(e, ""), MAX_OTP_TRIES - used));
            return;
          }
          if (otpRequired(e) !== null) {
            // The code ran out or was used up: only a new code can go on.
            setTries(MAX_OTP_TRIES);
            setOtpError("That code has expired. Ask for a new code.");
            return;
          }
          setOtpError(apiErrorMessage(e, "Could not start the boost"));
        },
      },
    );
  };
  const outOfTries = tries >= MAX_OTP_TRIES;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Boost this video</DialogTitle>
          <DialogDescription>Runs on your own Meta ad account. You pay Meta for the ads; MarketFlow never handles that money.</DialogDescription>
        </DialogHeader>

        {boostID ? (
          <BoostProgress boost={boost.data} onPaid={() => paid.mutate(boostID)} paying={paid.isPending} />
        ) : otp ? (
          <div className="space-y-3">
            <p className="text-sm">
              {otp.limit > 0 ? `Boosts of ${money(otp.limit, "KES")} or more need your go-ahead. ` : "This boost needs your go-ahead. "}
              We sent a 6-digit code to your WhatsApp <strong>{otp.to}</strong>. Enter it to launch.
            </p>
            <Field label="Code from WhatsApp" htmlFor="boost-otp" hint={expiryHint(otp.expiresAt)}>
              <Input
                id="boost-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                disabled={outOfTries || launch.isPending}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && code.length === 6 && !outOfTries) confirmCode();
                }}
              />
            </Field>
            {otpError && <p role="alert" className="text-sm text-destructive">{otpError}</p>}
            <Button size="sm" variant="outline" disabled={sendOtp.isPending || launch.isPending} onClick={() => requestCode(otp.body, otp.limit)}>
              {sendOtp.isPending ? "Sending..." : "Send a new code"}
            </Button>
          </div>
        ) : accounts.isSuccess && accounts.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No Meta ad account is connected.{" "}
            <Link href={`/${orgSlug}/settings/integrations`} className="font-medium text-primary hover:underline">
              Connect Meta
            </Link>
          </p>
        ) : (
          <div className="space-y-4">
            {loginEnded.length > 0 && (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/30">
                Meta ended the login behind {loginEnded.map((a) => a.name).join(" and ")}. A changed password or a security check does that.{" "}
                <Link href={`/${orgSlug}/settings/integrations`} className="font-medium text-primary hover:underline">
                  Connect Meta again
                </Link>
              </p>
            )}
            {hold && (
              <div role="status" className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/30">
                <p className="font-medium">
                  {hold.title} ({heldAccount?.name})
                </p>
                <p className="mt-1">
                  Until then Facebook refuses every new ad on this account, this one too. Do you have an ad that stopped on it? Do not make it again: open it under{" "}
                  <Link href={`/${orgSlug}/campaigns`} className="font-medium text-primary hover:underline">
                    Campaigns
                  </Link>{" "}
                  and press Try again. This note goes away after the first ad Facebook accepts.
                </p>
                <details className="mt-2">
                  <summary className="cursor-pointer font-medium">What to do on Facebook</summary>
                  <p className="mt-2 text-muted-foreground">{hold.text}</p>
                  <RemedySteps steps={hold.steps} links={hold.links} />
                </details>
              </div>
            )}
            <AdGoal
              value={objective}
              onChange={setObjective}
              note={objectivePicked === null ? p?.goal_note : undefined}
              termsURL={objective === "leads" || p?.goal_note ? p?.lead_terms_url : undefined}
              whatsappURL={p?.whatsapp_link_url}
              whatsappMissing={p?.whatsapp_missing}
            />
            {otherVideos.length > 0 && (
              <fieldset className="space-y-2 rounded-lg border border-border p-3">
                <legend className="px-1 text-sm font-medium">Also run (optional, up to 2)</legend>
                <p className="text-xs text-muted-foreground">
                  {dynamic
                    ? "Same budget and dates. Meta mixes these videos with your hooks in one ad and shows each person the best mix."
                    : "Same budget and dates. After 48 hours MarketFlow pauses any video that costs twice as much per result as the best one."}
                </p>
                {otherVideos.map((o) => (
                  <label key={o.assetId} className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" checked={extras.includes(o.assetId)} onChange={() => toggleExtra(o.assetId)} disabled={!extras.includes(o.assetId) && extras.length >= 2} />
                    {o.label}
                  </label>
                ))}
              </fieldset>
            )}
            <BoostArea
              accountId={acct}
              country={audienceFor(audience).countries[0]}
              mode={near ? "near" : "country"}
              onMode={(m) => {
                setArea(m);
                // A preset over several countries has no meaning around a town.
                if (m === "near" && !AUDIENCE_PRESETS.find((a) => a.value === audience)?.near) setAudience(AUDIENCE_PRESETS[0].value);
              }}
              places={places}
              onPlaces={(next) => {
                setPlaces(next);
                setArea("near");
              }}
              town={p?.place}
              limits={{ min: p?.radius_min_km, max: p?.radius_max_km, start: p?.radius_km }}
            />
            <Field label="Who sees it" htmlFor="boost-audience">
              <select id="boost-audience" className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={audience} onChange={(e) => setAudience(e.target.value)}>
                {AUDIENCE_PRESETS.filter((a) => !near || a.near).map((a) => (
                  <option key={a.value} value={a.value}>
                    {near ? a.near : a.label}
                  </option>
                ))}
              </select>
              {(cities.length > 0 || !!ageMin) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {cities.length > 0 ? `Shows in ${areaText(cities)}. ` : null}
                  {ageMin ? (
                    <>
                      {ageMin} and over.{" "}
                      <button type="button" className="underline" onClick={() => setAgeMin(null)}>
                        Undo
                      </button>
                    </>
                  ) : null}
                </p>
              )}
            </Field>
            {(signals.isLoading || signals.data?.applies) && (
              <BoostInterests loading={signals.isLoading} found={signals.data?.interests ?? null} value={interestsPicked} onChange={setInterests} />
            )}
            {(review.data?.length ?? 0) > 0 && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900 dark:bg-amber-950/30" aria-live="polite">
                <p className="text-sm font-medium">Before you boost</p>
                <ul className="space-y-2">
                  {review.data!.map((t) => (
                    <li key={t.code} className="flex items-start justify-between gap-3 text-sm">
                      <span>{t.message}</span>
                      {t.apply && (
                        <Button type="button" size="sm" variant="outline" className="shrink-0" onClick={() => applyTip(t)}>
                          Use this
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Field label="Ad account" htmlFor="boost-account">
              <select id="boost-account" className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={acct} onChange={(e) => setAccount(e.target.value)}>
                {(accounts.data ?? []).map((a) => (
                  <option key={a.connected_account_id} value={a.connected_account_id} disabled={!a.active}>
                    {a.name}{a.currency ? ` (${a.currency})` : ""}{a.problem ? `: ${a.problem}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Runs as this Facebook Page" htmlFor="boost-page">
              <select id="boost-page" className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-sm" value={pg} onChange={(e) => setPage(e.target.value)}>
                {fbPages.map((p) => (
                  <option key={p.id} value={p.id}>{p.display_name}</option>
                ))}
              </select>
            </Field>
            {objective === "traffic" && (
              <Field label="Link" htmlFor="boost-link" hint={link && link === (p?.link || defaultLink) ? "This ad's own lead page, tagged so you can see which leads it brings." : undefined}>
                <Input id="boost-link" type="url" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
              </Field>
            )}
            {canDynamic && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
                <div className="space-y-1">
                  <label htmlFor="boost-dynamic" className="text-sm font-medium">Test my hooks and videos</label>
                  <p className="text-xs text-muted-foreground">
                    One ad mixes your hooks and videos, Meta shows each person the best mix, and MarketFlow reads back which hook and video won so your next ads start from it.
                  </p>
                </div>
                <Switch id="boost-dynamic" checked={dynamicPicked} onCheckedChange={setDynamic} aria-label="Test my hooks and videos" />
              </div>
            )}
            {objective === "leads" && (
              <Field
                label="Your privacy policy link"
                htmlFor="boost-privacy"
                hint={
                  p?.privacy_prompt && privacy === p.privacy_url ? (
                    <>
                      {p.privacy_prompt}{" "}
                      <Link href={`/${orgSlug}/settings/profile`} className="font-medium text-primary hover:underline">
                        Add it
                      </Link>
                    </>
                  ) : (
                    "People fill a short Facebook form (name, phone, email). Meta shows this link on it and requires one."
                  )
                }
              >
                <Input id="boost-privacy" type="url" placeholder="https://" value={privacy} onChange={(e) => setPrivacy(e.target.value)} />
              </Field>
            )}
            <CapsuleTabs
              label="How the budget is spent"
              value={budgetMode}
              onChange={(m) => {
                // The amount typed keeps its meaning: a total becomes its share of a day and back.
                if (m !== budgetMode && budget > 0) setBudget(m === "daily" ? Math.ceil(budget / Math.max(1, days)) : budget * days);
                setBudgetMode(m);
                if (m === "total") {
                  setNoEndDate(false);
                  setConfirmNoEnd(false);
                }
              }}
              options={[
                { value: "total" as const, label: "Total for the dates" },
                { value: "daily" as const, label: "Per day" },
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label={daily ? "Budget per day" : "Total budget"} htmlFor="boost-budget">
                <MoneyInput id="boost-budget" currency={q?.currency || budgetCurrency} wholeOnly min={1} value={budget || null} onChange={(v) => setBudget(Math.max(0, v ?? 0))} />
              </Field>
              <Field label="Days" htmlFor="boost-days" hint={openEnded ? "Runs until you pause it; the quote shows these days." : undefined}>
                <Input id="boost-days" type="number" min={1} max={90} value={days} onChange={(e) => setDays(Math.min(90, Math.max(1, Number(e.target.value))))} />
              </Field>
            </div>
            {daily && (
              <div className="space-y-2">
                <label className="flex min-h-10 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={noEndDate}
                    onChange={(e) => {
                      setNoEndDate(e.target.checked);
                      setConfirmNoEnd(false);
                    }}
                  />
                  No end date: keep it running until I pause it
                </label>
                {noEndDate && (
                  <label className="flex min-h-10 items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2 text-sm dark:border-amber-900 dark:bg-amber-950/30">
                    <input type="checkbox" className="mt-1" checked={confirmNoEnd} onChange={(e) => setConfirmNoEnd(e.target.checked)} />
                    <span>
                      I understand this spends {money(budget, q?.currency || budgetCurrency)} every day, about {money(budget * 30, q?.currency || budgetCurrency)} a month, until I pause it.
                    </span>
                  </label>
                )}
                {!!q?.min_daily && budget < q.min_daily && (
                  <p className="text-xs text-destructive">
                    Meta needs at least {money(q.min_daily, q.currency)} a day on this account.{" "}
                    <button type="button" className="underline" onClick={() => setBudget(q.min_daily ?? budget)}>
                      Use {money(q.min_daily, q.currency)}
                    </button>
                  </p>
                )}
              </div>
            )}
            <Field label="Headline" htmlFor="boost-headline" hint="The bold line under the video: what it is and where, in under 40 characters. It is written for you; change it as you like.">
              <Input id="boost-headline" maxLength={60} value={headline} placeholder="Coding class for kids 6 to 10 in Kisumu" onChange={(e) => setHeadline(e.target.value)} />
            </Field>
            <AdText id="boost-text" goal={objective} value={message} onChange={setMessage} />

            {accounts.isSuccess && !hasKES && !restricted && !locked && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm">
                <span className="flex-1">To pay Meta with M-Pesa you need a KES ad account.</span>
                <Button size="sm" variant="outline" disabled={createKES.isPending} onClick={() => createKES.mutate()}>
                  {createKES.isPending ? "Creating..." : "Create a KES ad account"}
                </Button>
              </div>
            )}
            {quote.isError && <p className="text-sm text-destructive">{apiErrorMessage(quote.error, "Could not check the ad account")}</p>}
            {q && (
              <div className="space-y-1 rounded-lg border border-border p-3 text-sm">
                <p>
                  Paid to Meta by you:{" "}
                  <strong>
                    {q.budget_mode === "daily"
                      ? `${money(q.daily_budget ?? 0, q.currency)} a day${q.no_end_date ? " until you pause it" : `, ${money(q.budget, q.currency)} for ${q.days} ${q.days === 1 ? "day" : "days"}`}`
                      : money(q.budget, q.currency)}
                  </strong>
                  {q.funding === "card" && " (charged to your card as the ads run)"}
                </p>
                {q.funding === "prepaid" && <p className="text-muted-foreground">Your Meta balance covers it.</p>}
                {(q.funding === "needs_funds" || q.funding === "unknown") && (
                  <p className="text-muted-foreground">
                    {q.funding === "needs_funds"
                      ? `Pay ${money(toPay(q.shortfall, q.tax_percent), q.currency)} on Meta before it can start.${q.tax_percent ? ` Meta takes ${q.tax_percent}% tax (VAT) off first, and ${money(q.shortfall, q.currency)} is left for your ads.` : ""}`
                      : "Add the budget on Meta before it can start."}
                  </p>
                )}
                <p>MarketFlow launch: <strong>{q.launch_credits === 0 ? "included in your plan" : `${q.launch_credits} AI credits`}</strong></p>
                {noCredits && <BuyCreditsBadge />}
                {q.blockers?.map((b) => (
                  <p key={b} className="text-destructive">{b}</p>
                ))}
                {q.limit_note && (
                  <p className="text-destructive">
                    {q.limit_note}{" "}
                    <a href={metaBillingURL(q.ad_account_id)} target="_blank" rel="noopener noreferrer" className="font-medium text-primary hover:underline">
                      Open Meta billing
                    </a>
                  </p>
                )}
                {!!q.min_budget && q.budget < q.min_budget && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span>
                      Recommended for {q.days} {q.days === 1 ? "day" : "days"}: <strong>{money(q.recommended_budget ?? q.min_budget, q.currency)}</strong>
                    </span>
                    <Button size="sm" variant="outline" onClick={() => {
                        const total = q.recommended_budget ?? q.min_budget ?? 0;
                        setBudget(daily ? Math.ceil(total / Math.max(1, q.days)) : total);
                      }}>
                      Use {money(q.recommended_budget ?? q.min_budget, q.currency)}
                    </Button>
                  </div>
                )}
              </div>
            )}
            <details className="rounded-lg border border-border p-3 text-sm">
              <summary className="min-h-6 cursor-pointer font-medium">What MarketFlow improves, and when</summary>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">
                <li><strong className="text-foreground">Before you launch:</strong> the area around your town, the interests to start from, the budget Meta needs to learn, the headline and the ad text are filled in. What else would help shows above with its fix.</li>
                <li><strong className="text-foreground">At launch:</strong> an empty headline is written for you, and Meta&apos;s automatic improvements your plan includes are switched on. A sales ad gets Meta&apos;s &quot;Customer lifecycle strategy&quot; set to all audiences, so new and earlier customers can both order. The ad waits until Meta approves it and the budget is in place.</li>
                <li><strong className="text-foreground">While it runs:</strong> results are read every hour, a video that costs twice as much per result as the best one is paused after 48 hours, and a daily check improves the campaign. You see every change on the campaign page and can undo it.</li>
              </ul>
            </details>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {needsPhone && (
              <a href={ACCOUNTS_URL} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>
                Open account settings
              </a>
            )}
          </div>
        )}

        {!boostID && otp && (
          <DialogFooter>
            <Button variant="outline" onClick={() => setOtp(null)} disabled={launch.isPending}>Back</Button>
            <Button onClick={confirmCode} disabled={launch.isPending || outOfTries || code.length !== 6}>
              {launch.isPending ? "Checking..." : "Confirm and launch"}
            </Button>
          </DialogFooter>
        )}
        {!boostID && !otp && (
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={launch.isPending || sendOtp.isPending}>Cancel</Button>
            <Button onClick={submit} disabled={launch.isPending || sendOtp.isPending || blocked || !pg || !message.trim() || message.trim().length > AD_TEXT_LIMIT || (objective === "leads" && !privacy.trim().startsWith("https://"))}>
              {sendOtp.isPending ? "Sending code..." : launch.isPending ? "Starting..." : "Confirm and launch"}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function BoostProgress({ boost, onPaid, paying }: { boost?: Awaited<ReturnType<typeof adsApi.get>>; onPaid: () => void; paying: boolean }) {
  const retry = useBoostRetry();
  if (!boost) return <p className="text-sm text-muted-foreground">Starting...</p>;
  const stage = boost.launch?.stage ?? "campaign";
  const q = boost.quote;
  const failed = stage === "failed";
  const needsFunds = !failed && q && (q.funding === "needs_funds" || q.funding === "unknown") && !boost.launch?.paid_confirmed;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ToneBadge tone={failed ? "danger" : stage === "live" ? "success" : "info"}>{STAGE_LABEL[stage] ?? stage}</ToneBadge>
      </div>
      {failed && (
        <>
          {boost.remedy ? (
            <div role="alert" className="text-sm">
              <p className="font-medium">{boost.remedy.title}.</p>
              <p className="mt-1 text-muted-foreground">{boost.remedy.text}</p>
              <RemedySteps steps={boost.remedy.steps} links={boost.remedy.links} said={boost.remedy.said} />
            </div>
          ) : (
            boost.launch?.error && <p role="alert" className="text-sm text-destructive">{boost.launch.error}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {boost.retryable && (
              <Button variant="outline" disabled={retry.isPending} onClick={() => retry.mutate(boost.id)}>
                {retry.isPending ? "Trying again..." : "Try again"}
              </Button>
            )}
            <ChangeText campaignId={boost.id} status="failed" />
            <ChangeGoal campaignId={boost.id} status="failed" />
          </div>
        </>
      )}
      {needsFunds && q && (
        <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <p>
            Pay {money(toPay(liveShortfall(boost.launch?.funding_seen, q), q.tax_percent), q.currency)} on your Meta ad account.
            {q.tax_percent
              ? ` Meta takes ${q.tax_percent}% tax (VAT) off first, and ${money(liveShortfall(boost.launch?.funding_seen, q), q.currency)} is left for your ads.`
              : ""}{" "}
            On a KES account Meta offers M-Pesa.
          </p>
          {boost.launch?.funding_seen && (
            <p className="text-xs text-muted-foreground">
              {boost.launch.funding_seen.balance > 0
                ? `Balance on Meta: ${money(boost.launch.funding_seen.balance, boost.launch.funding_seen.currency || q.currency)}. `
                : ""}
              Checked {timeAgo(boost.launch.funding_seen.at)}; we keep checking (every minute at first, then every 15 minutes) and start the boost as soon as it is covered.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <a href={metaBillingURL(q.ad_account_id)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "sm" })}>
              Add funds on Meta
            </a>
            <Button size="sm" variant="outline" disabled={paying} onClick={onPaid}>I&apos;ve paid</Button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {failed ? "Nothing was spent. You can close this; the ad and these choices stay on its campaign page." : "You can close this; the boost keeps going and shows on its campaign page."}
      </p>
    </div>
  );
}
