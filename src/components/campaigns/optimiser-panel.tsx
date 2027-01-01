"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, ImageOff, RefreshCw, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, GlassPanel, ToneBadge } from "@/components/ui-kit";
import type { Tone } from "@/components/ui-kit/status-badge";
import { LockedList, RefusalNote } from "@/components/billing/plan-notes";
import { apiErrorMessage } from "@/lib/api/errors";
import {
  CHANGE_LABEL,
  approveText,
  canDelete,
  canRetry,
  changeLabel,
  mediaItem,
  mergeChanges,
  needsOwner,
  optimiserApi,
  scoreText,
  type OptimiserChange,
  type ScorePoint,
} from "@/lib/api/optimiser";
import { checkNowRefusal, planRefusal, type PlanRefusal } from "@/lib/api/plan-limits";

const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** A platform score (Google's optimisation score, Meta's opportunity score) with its week's change and a small line of the last 30 days. */
function ScoreLine({ label, points }: { label: string; points?: ScorePoint[] }) {
  const text = scoreText(points);
  if (!points || !text) return null;
  const last = points.slice(-30);
  const w = 96;
  const h = 20;
  const lo = Math.min(...last.map((p) => p.s));
  const hi = Math.max(...last.map((p) => p.s));
  const span = hi - lo || 1;
  const line = last
    .map((p, i) => `${last.length === 1 ? w : (i / (last.length - 1)) * w},${h - 2 - ((p.s - lo) / span) * (h - 4)}`)
    .join(" ");
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}:</span>
      <span className="font-medium">{text}</span>
      {last.length > 1 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="text-primary" role="img" aria-label={`${label}, last ${last.length} days`}>
          <polyline points={line} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
}

/** One picture of a change, Google's or ours. One that was removed since shows an icon, not a broken image. */
function PictureTile({ href, label }: { href: string; label: string }) {
  const [gone, setGone] = useState(false);
  const tile = "flex size-12 items-center justify-center rounded-md border border-border";
  if (gone) {
    return (
      <span className={`${tile} text-muted-foreground`} role="img" aria-label="Picture no longer available" title="Picture no longer available">
        <ImageOff className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" title={label || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={href} alt={label} loading="lazy" onError={() => setGone(true)} className={`${tile} object-cover`} />
    </a>
  );
}

/** The words that differ between the Google and Meta panels; everything else is shared. */
export const PANEL_TEXT = {
  google: {
    name: "Google",
    ads: "Google Ads",
    description:
      "MarketFlow applies free improvements on its own (texts, videos, Google's automatic assets and its suggestions that cost nothing, a lead page, a lead form, better placements) and lists them here with Undo. Anything that changes what you spend waits for your approval, here or by replying YES to the Monday summary on WhatsApp.",
    campaignScore: "This campaign's optimisation score",
    accountScore: "Account optimisation score",
  },
  meta: {
    name: "Meta",
    ads: "Meta Ads Manager",
    description:
      "MarketFlow turns on automatic placements and Advantage+ audience on your running ad sets when they cost nothing more, each with Undo. It also reads Meta's recommendations and your ads' quality, engagement and conversion rankings every day. Meta cannot undo a recommendation once it is applied, so each one waits for your Apply; the ones that change spend are marked. Rankings below average come with the steps and a link to the ad in Ads Manager.",
    campaignScore: "",
    accountScore: "Meta opportunity score",
  },
  tiktok: {
    name: "TikTok",
    ads: "TikTok Ads Manager",
    description:
      "TikTok's API does not let MarketFlow change these settings, so they are listed as steps with a link to the right place in TikTok Ads Manager. Dismiss a step once it is done or if you do not want it.",
    campaignScore: "",
    accountScore: "",
  },
  youtube: {
    name: "YouTube",
    ads: "YouTube Studio",
    description:
      "MarketFlow checks the videos it posted to your YouTube channel every day. It adds the link people act on and tags to the description, and puts each video in your channel's playlist, each with Undo. Titles, captions, chapters and thumbnails come as steps with a link to YouTube Studio, and a step clears once the video passes.",
    campaignScore: "",
    accountScore: "",
  },
} as const;

export type PanelPlatform = keyof typeof PANEL_TEXT;

/** How long the list keeps looking for a result that takes longer, and how often. */
const WORKING_FOR_MS = 5 * 60_000;
const WORKING_REFRESH_MS = 15_000;

const tone = (c: OptimiserChange): Tone =>
  c.status === "applied" || c.status === "approved" || c.status === "resolved"
    ? "success"
    : c.status === "pending" || c.status === "manual"
      ? "warning"
      : c.status === "failed"
        ? "danger"
        : "neutral";

/**
 * What MarketFlow changed on this campaign by itself (free improvements, each with Undo) and what
 * waits for the owner. Anything that changes spend is never applied without Approve. Each change
 * shows once, with its current status; earlier tries that failed are folded under it.
 */
export function OptimiserPanel({
  accountId,
  campaignId,
  platform = "google",
}: {
  /** The connected ad account; "" for YouTube, whose audit is read by platform. */
  accountId: string;
  campaignId: string;
  platform?: PanelPlatform;
}) {
  const text = PANEL_TEXT[platform];
  const youtube = platform === "youtube";
  // Check now runs on Google and Meta ad accounts only.
  const canCheck = platform === "google" || platform === "meta";
  const scope = youtube ? "youtube" : accountId;
  const qc = useQueryClient();
  const [replace, setReplace] = useState<OptimiserChange | null>(null);
  // A plan refusal (a storage limit on Approve, or Check now outside the plan) stays on the panel
  // with the upgrade link until the next action.
  const [refusal, setRefusal] = useState<PlanRefusal | null>(null);
  const key = ["ads-optimise", scope, campaignId];
  // Work the platform takes longer over goes on after the answer (at most five minutes), so the list
  // is read again until its result is in.
  const [workingUntil, setWorkingUntil] = useState(0);
  const refetchInterval = () => (Date.now() < workingUntil ? WORKING_REFRESH_MS : false);
  const stillWorking = () => {
    setWorkingUntil(Date.now() + WORKING_FOR_MS);
    toast.info(`${text.name} takes a little longer. MarketFlow goes on by itself and the result shows here.`);
  };
  const q = useQuery({
    queryKey: key,
    queryFn: () => optimiserApi.log(youtube ? { platform: "youtube" } : { account_id: accountId, campaign_id: campaignId }),
    refetchInterval,
  });
  // Account-wide changes (placement exclusions, conversions) carry no campaign; they show here too.
  const account = useQuery({
    queryKey: ["ads-optimise", accountId],
    queryFn: () => optimiserApi.log({ account_id: accountId }),
    enabled: !youtube,
    refetchInterval,
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "undo" | "approve" | "dismiss" }) => optimiserApi.act(id, action),
    onMutate: () => setRefusal(null),
    onSuccess: (c) => {
      if (c.working) stillWorking();
      else if (c.status === "manual") toast.warning(c.error || `This one needs a step in ${text.ads}`);
      else toast.success(c.status === "undone" ? "Undone" : c.status === "dismissed" ? "Dismissed" : "Applied");
      void qc.invalidateQueries({ queryKey: ["ads-optimise", scope] });
      void qc.invalidateQueries({ queryKey: ["google-assets", accountId] });
      // Google-made images go to Brand images, and Undo takes them out again.
      if (c.kind === "google_images_share") void qc.invalidateQueries({ queryKey: ["brand-images"] });
    },
    onError: (e) => {
      const r = planRefusal(e);
      if (r) setRefusal(r);
      else toast.error(apiErrorMessage(e, "The platform did not accept it"));
    },
  });
  const run = useMutation({
    mutationFn: () => optimiserApi.runNow(accountId),
    onMutate: () => setRefusal(null),
    onSuccess: (r) => {
      if (r.working) stillWorking();
      else if (r.error) toast.warning(`Checked, with a problem: ${r.error}`);
      else toast.success(`Checked. Earlier refusals were tried again; each one shows what ${text.name} said.`);
      void qc.invalidateQueries({ queryKey: ["ads-optimise", scope] });
    },
    onError: (e) => {
      const r = planRefusal(e);
      if (r) setRefusal(r.code === "plan_required" ? { ...r, message: checkNowRefusal(r) } : r);
      else toast.error(apiErrorMessage(e, "Could not check now"));
    },
  });
  const retry = useMutation({
    mutationFn: (id: string) => optimiserApi.retry(id),
    onSuccess: (c) => {
      if (c.working) stillWorking();
      else if (c.status === "applied") toast.success(`Done. ${text.name} accepted it this time.`);
      else if (c.status === "resolved") toast.success(`Already fixed in ${text.ads}.`);
      else toast.warning(c.error ? `Still not accepted: ${c.error}` : "Tried again; nothing changed yet.");
      void qc.invalidateQueries({ queryKey: ["ads-optimise", scope] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not try again")),
  });
  const [deleting, setDeleting] = useState<OptimiserChange | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => optimiserApi.remove(id),
    onSuccess: () => {
      toast.success("Deleted");
      void qc.invalidateQueries({ queryKey: ["ads-optimise", scope] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete it")),
  });
  const lastChecked = account.data?.last_checked_at ?? q.data?.last_checked_at;
  const rows = mergeChanges(q.data?.changes ?? [], account.data?.changes ?? []);
  const yours = rows.filter(needsOwner);
  const done = rows.filter((c) => !needsOwner(c));
  const canManage = q.data?.can_manage ?? false;

  const item = (c: OptimiserChange) => (
    <li key={c.id} className="rounded-xl border border-border px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{c.title}</p>
          {c.points && c.points.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
              {c.points.slice(0, 12).map((p) => (
                <li key={p} className="wrap-break-word">{p}</li>
              ))}
            </ul>
          )}
          {c.media && c.media.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Pictures and videos">
              {c.media.slice(0, 12).map((m, i) => {
                const it = mediaItem(m);
                return (
                  <li key={`${m.url}-${i}`}>
                    {it.kind === "video" ? (
                      <a
                        href={it.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs font-medium hover:bg-muted"
                      >
                        {it.label} <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    ) : (
                      <PictureTile href={it.href} label={it.label} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {c.error && <p className={`mt-1 wrap-break-word ${c.status === "manual" ? "text-foreground" : "text-destructive"}`}>{c.error}</p>}
          {c.steps && c.steps.length > 0 && (
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              {c.steps.map((s, i) => (
                <li key={i} className="wrap-break-word">{s}</li>
              ))}
            </ol>
          )}
          {c.links && c.links.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {c.links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted"
                >
                  {l.label} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {when.format(new Date(c.last_at ?? c.at))}
            {c.by ? `, ${c.by}` : ""}
          </p>
          {c.attempts && c.attempts.length > 0 && (
            <details className="mt-1 text-xs text-muted-foreground">
              <summary className="cursor-pointer select-none">
                {c.attempts.length === 1 ? "1 earlier try" : `${c.attempts.length} earlier tries`}
              </summary>
              <ul className="mt-1 space-y-0.5 pl-4">
                {c.attempts.map((a, i) => (
                  <li key={`${a.at}-${i}`} className="wrap-break-word">
                    {when.format(new Date(a.at))}: {a.error || (a.status === "checked" ? "Checked again" : CHANGE_LABEL[a.status]) || a.status}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {c.changes_spend && <ToneBadge tone="warning">Changes spend</ToneBadge>}
          <ToneBadge tone={tone(c)}>{changeLabel(c)}</ToneBadge>
          {canManage && c.can_undo && (
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "undo" })}>
              <RotateCcw /> Undo
            </Button>
          )}
          {canManage && c.status === "pending" && (
            <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "approve" })}>
              <Check /> {approveText(c)}
            </Button>
          )}
          {canManage && c.status === "manual" && c.approve_label && (
            <Button size="sm" disabled={act.isPending} onClick={() => setReplace(c)}>
              <Check /> {c.approve_label}
            </Button>
          )}
          {canManage && canRetry(c) && (
            <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate(c.id)}>
              <RefreshCw /> Try again
            </Button>
          )}
          {canManage && (c.status === "pending" || c.status === "manual" || c.status === "failed") && (
            <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "dismiss" })}>
              <X /> Dismiss
            </Button>
          )}
          {canManage && canDelete(c) && (
            <Button size="sm" variant="ghost" disabled={remove.isPending} onClick={() => setDeleting(c)}>
              <Trash2 /> Delete
            </Button>
          )}
        </div>
      </div>
    </li>
  );

  // A business without a YouTube channel (or nothing checked yet) sees no YouTube panel.
  if (youtube && (!q.isSuccess || rows.length === 0)) return null;

  return (
    <GlassPanel
      title={youtube ? "Your YouTube videos" : "Automatic improvements"}
      description={text.description}
      actions={
        canManage && canCheck ? (
          <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>
            <RefreshCw /> {run.isPending ? "Checking..." : "Check now"}
          </Button>
        ) : undefined
      }
    >
      <ConfirmDialog
        open={replace !== null}
        onOpenChange={(open) => !open && setReplace(null)}
        title="Create a new asset group?"
        description="MarketFlow makes a new asset group in this campaign that opens your lead page, with the same texts, pictures, videos and signals. Google reviews it first; once Google shows it as Eligible, MarketFlow pauses the old asset group. Undo removes the new group and turns the old one back on."
        confirmLabel="Create it"
        variant="default"
        pending={act.isPending}
        onConfirm={() => {
          if (replace) act.mutate({ id: replace.id, action: "approve" }, { onSettled: () => setReplace(null) });
        }}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete this change for good?"
        description={`It disappears from this list with its earlier tries. Nothing changes in ${text.ads}.`}
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting.id, { onSettled: () => setDeleting(null) });
        }}
      />
      {lastChecked && <p className="mb-2 text-xs text-muted-foreground">Last checked {when.format(new Date(lastChecked))}</p>}
      {text.campaignScore && <ScoreLine label={text.campaignScore} points={q.data?.score?.campaign} />}
      {text.accountScore && <ScoreLine label={text.accountScore} points={account.data?.score?.account} />}
      {platform === "google" && account.data?.recommendation_mode === "approve" && (
        <p className="mb-2 text-xs text-muted-foreground">Google&apos;s suggestions that cost nothing wait for your approval (Settings, Ads setup, Ad automation).</p>
      )}
      {refusal && <RefusalNote refusal={refusal} className="mb-3" />}
      {(q.isLoading || account.isLoading) && <div className="h-16 animate-pulse rounded-xl bg-muted/50" />}
      {q.isError && <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Could not load the improvements")}</p>}
      {q.isSuccess && rows.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet. MarketFlow checks {youtube ? "your videos" : "this campaign"} once a day.</p>}
      {yours.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Waiting for you</p>
          <ul className="space-y-2">{yours.map(item)}</ul>
        </div>
      )}
      {done.length > 0 && (
        <div className={yours.length > 0 ? "mt-4 space-y-2" : "space-y-2"}>
          <p className="text-sm font-medium">Done and tried</p>
          <ul className="space-y-2">{done.map(item)}</ul>
        </div>
      )}
      <LockedList locked={q.data?.locked ?? account.data?.locked} className="mt-4" />
    </GlassPanel>
  );
}
