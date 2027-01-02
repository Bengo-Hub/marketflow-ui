"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ArrowLeft, CircleStop, ExternalLink, Eye, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CapsuleTabs, ConfirmDialog, ErrorState, GlassPanel, StatusBadge, ToneBadge } from "@/components/ui-kit";
import { useAdminLocked, useIsRestricted } from "@/hooks/use-access";
import { useBoostRetry, useBoostRetryable } from "@/hooks/use-campaigns";
import { apiErrorMessage } from "@/lib/api/errors";
import { formatMoney } from "@/lib/api/campaigns";
import { AD_DAYS, CHATS, LAUNCH_RUNNING, PLATFORM_LABEL, adCampaignsApi, fixesHeading } from "@/lib/api/ad-campaigns";
import { OptimiserPanel } from "@/components/campaigns/optimiser-panel";
import { CampaignSetupPanel } from "@/components/campaigns/campaign-setup-panel";
import { GoogleAssetsPanel } from "@/components/campaigns/google-assets-panel";
import { SearchThemesPanel } from "@/components/campaigns/search-themes-panel";
import { BudgetCard } from "@/components/campaigns/budget-card";
import { ChangeGoal } from "@/components/campaigns/change-goal";
import { ChangeText } from "@/components/campaigns/change-text";
import { RemedySteps } from "@/components/campaigns/remedy";

const num = new Intl.NumberFormat();
// A campaign that may still serve can be ended, and one whose launch failed can be cleared away;
// completed or removed ones have nothing to end.
const ENDABLE = new Set(["active", "paused", "not_delivering", "in_review", "failed"]);
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });

/**
 * One campaign running on Google Ads, Meta or TikTok: status and the platform's own reasons,
 * totals and results per day, the Manage and public View links, and pause or resume for admins.
 */
export default function LiveCampaignPage() {
  const { orgSlug, platform, account, external } = useParams<{ orgSlug: string; platform: string; account: string; external: string }>();
  const ext = decodeURIComponent(external);
  const [days, setDays] = useState(30);
  const [confirm, setConfirm] = useState(false);
  const qc = useQueryClient();
  const locked = useAdminLocked();
  const restricted = useIsRestricted();
  const q = useQuery({
    queryKey: ["ad-campaign", platform, account, ext, days],
    queryFn: () => adCampaignsApi.get(platform, account, ext, days),
    // An ad being set up changes by itself: review, then money, then running.
    refetchInterval: (s) => (s.state.data?.row.status_codes?.includes(LAUNCH_RUNNING) ? 60_000 : false),
  });
  const r = q.data?.row;
  // An ad MarketFlow could not finish setting up: Meta shows it as paused, but only Try again helps.
  const retryable = useBoostRetryable(r?.campaign_id ? { id: r.campaign_id, status: r.status, platform, meta_campaign_id: ext } : undefined);
  const retry = useBoostRetry();
  const toggle = useMutation({
    mutationFn: () => adCampaignsApi.setActive(platform, account, ext, r?.status !== "active"),
    onSuccess: () => {
      setConfirm(false);
      toast.success(r?.status === "paused" ? "Campaign resumed" : "Campaign paused");
      void qc.invalidateQueries({ queryKey: ["ad-campaign"] });
      void qc.invalidateQueries({ queryKey: ["ad-campaigns"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The platform did not accept the change")),
  });
  // End for good (item 25): the campaign is deleted on its platform, which cannot be undone, so the
  // confirm offers Pause instead. Its archived videos can then be deleted forever. When the
  // platform refuses, the answer says what happened instead (archived or paused) and why.
  const [ending, setEnding] = useState(false);
  const end = useMutation({
    mutationFn: () => adCampaignsApi.end(platform, account, ext, r?.name ?? ""),
    onSuccess: (d) => {
      setEnding(false);
      if (d?.kept) toast.warning(d.message || "The platform did not end the campaign", { duration: 15_000 });
      else toast.success("Campaign ended. Its archived videos can now be deleted forever.");
      void qc.invalidateQueries({ queryKey: ["ad-campaign"] });
      void qc.invalidateQueries({ queryKey: ["ad-campaigns"] });
      void qc.invalidateQueries({ queryKey: ["campaigns"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The platform did not end the campaign")),
  });
  const label = PLATFORM_LABEL[platform] ?? platform;
  const endable = !!r && ENDABLE.has(r.status);
  const results = r?.results_are || "Results";

  return (
    <div className="space-y-6">
      <Link href={`/${orgSlug}/campaigns`} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All campaigns
      </Link>
      {q.isError && <ErrorState message={apiErrorMessage(q.error, "Could not load this campaign.")} onRetry={() => void q.refetch()} />}
      {q.isLoading && <div className="glass h-40 animate-pulse rounded-[1.25rem]" />}
      {r && q.data && (
        <>
          <div className="glass rounded-[1.25rem] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-semibold tracking-tight">{r.name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={r.status} />
                  <ToneBadge>{label}</ToneBadge>
                  {r.made_in_marketflow && <ToneBadge tone="primary">Made in MarketFlow</ToneBadge>}
                  {r.objective && <ToneBadge tone="info">{r.objective}</ToneBadge>}
                  {r.account_name && <span className="text-xs text-muted-foreground">{r.account_name}</span>}
                  {r.daily_budget ? <span className="text-xs text-muted-foreground">{formatMoney(r.daily_budget, r.currency)} a day</span> : null}
                </div>
                {r.fixes && r.fixes.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-medium">{fixesHeading(r.status, r.fixes)}</p>
                    <ul className="space-y-2">
                      {r.fixes.map((f) => (
                        <li
                          key={f.code}
                          className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
                            f.severity === "blocking" ? "border-destructive/30 bg-destructive/10" : f.severity === "limiting" ? "border-warning/30 bg-warning/10" : "border-border bg-muted/40"
                          }`}
                        >
                          <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${f.severity === "blocking" ? "text-destructive" : f.severity === "limiting" ? "text-warning" : "text-muted-foreground"}`} />
                          <div>
                            <span className="font-medium">{f.title}.</span>{" "}
                            <span className="text-muted-foreground">{f.fix}</span>
                            {f.link && (
                              <a
                                href={f.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-1 inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline"
                              >
                                {f.link_label || "Open in Google Ads"} <ExternalLink className="size-3.5" aria-hidden />
                              </a>
                            )}
                            <RemedySteps steps={f.steps} links={f.links} said={f.said} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : r.status_reasons && r.status_reasons.length > 0 && (
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                    {label} says: {r.status_reasons.join("; ")}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {r.view_url && (
                  <a href={r.view_url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">
                    <Eye className="h-4 w-4" /> Public page
                  </a>
                )}
                {r.manage_url && (
                  <a href={r.manage_url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
                    <ExternalLink className="h-4 w-4" /> Manage in {label}
                  </a>
                )}
                {!locked && !restricted && r.can_toggle && (r.status === "active" || r.status === "paused" || r.status === "not_delivering") && (
                  <Button variant="outline" onClick={() => setConfirm(true)}>
                    {r.status === "paused" ? <Play /> : <Pause />} {r.status === "paused" ? "Resume" : "Pause"}
                  </Button>
                )}
                {!locked && !restricted && retryable.data === true && r.campaign_id && (
                  <Button disabled={retry.isPending} onClick={() => retry.mutate(r.campaign_id!)}>
                    <RotateCcw /> {retry.isPending ? "Trying again..." : "Try again"}
                  </Button>
                )}
                {!locked && !restricted && platform === "meta" && r.campaign_id && (
                  <>
                    <ChangeText campaignId={r.campaign_id} status={r.status} />
                    <ChangeGoal campaignId={r.campaign_id} status={r.status} />
                  </>
                )}
                {!locked && !restricted && r.can_toggle && endable && (
                  <Button variant="outline" className="text-destructive" onClick={() => setEnding(true)}>
                    <CircleStop /> End campaign
                  </Button>
                )}
                {r.campaign_id && (
                  <Link href={`/${orgSlug}/campaigns/${r.campaign_id}`} className="inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-medium hover:bg-muted">
                    MarketFlow record
                  </Link>
                )}
                {platform === "google" && r.view_url && (
                  <p className="basis-full text-xs text-muted-foreground">Google lists ads on its public page only once the advertiser is verified.</p>
                )}
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">The public page is what anyone can see of your ads, safe to share. Manage opens the campaign in {label}, signed in as you.</p>
          </div>

          <CapsuleTabs label="Period" value={String(days)} onChange={(v) => setDays(Number(v))} options={AD_DAYS.map((d) => ({ value: String(d), label: `${d} days` }))} />
          {q.data.source.error && (
            <p role="alert" className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">{q.data.source.error}</p>
          )}

          <div className="grid gap-3 sm:grid-cols-5">
            {[
              ["Impressions", num.format(r.impressions)],
              ["Clicks", num.format(r.clicks)],
              [results, num.format(Math.round(r.conversions))],
              ["Spend", formatMoney(r.spend, r.currency)],
              ["MarketFlow leads", num.format(r.leads)],
            ].map(([k, v]) => (
              <div key={k} className="glass rounded-2xl p-4">
                <p className="text-xs text-muted-foreground">{k}</p>
                <p className="mt-1 font-display text-xl font-semibold tabular">{v}</p>
              </div>
            ))}
          </div>
          {r.results_are === CHATS && r.conversions > 0 && r.leads === 0 && (
            <p className="text-sm text-muted-foreground">
              These chats are in the WhatsApp of the number your Page uses. They count as MarketFlow leads once that number is connected under{" "}
              <Link href={`/${orgSlug}/settings/integrations`} className="font-medium text-primary underline-offset-2 hover:underline">Connected accounts</Link>.
            </p>
          )}

          {!restricted && (r.status === "active" || r.status === "paused" || r.status === "not_delivering" || r.status === "in_review") && (
            <BudgetCard platform={platform} accountId={account} campaignId={ext} campaignName={r.name} canEdit={!locked} />
          )}
          {platform === "google" && !restricted && <CampaignSetupPanel accountId={account} campaignId={ext} canEdit={!locked} />}
          {(platform === "google" || platform === "meta" || platform === "tiktok") && !restricted && (
            <div id="improvements" className="scroll-mt-24">
              <OptimiserPanel accountId={account} campaignId={ext} platform={platform} />
            </div>
          )}
          {/* The YouTube audit of the videos MarketFlow posted, which Google's video ads use too. */}
          {platform === "google" && !restricted && <OptimiserPanel accountId="" campaignId="" platform="youtube" />}
          {platform === "google" && !restricted && <GoogleAssetsPanel accountId={account} campaignId={ext} />}
          {platform === "google" && !restricted && <SearchThemesPanel />}

          <GlassPanel title="Day by day">
            {q.data.days.length === 0 ? (
              <p className="text-sm text-muted-foreground">No results in this period. A campaign that has not served shows nothing here; check the reasons above or open it in {label}.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="py-2">Day</th><th className="text-right">Impressions</th><th className="text-right">Clicks</th><th className="text-right">{results}</th><th className="text-right">Spend</th></tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {q.data.days.map((d) => (
                      <tr key={d.date}>
                        <td className="py-2">{dayFmt.format(new Date(`${d.date}T12:00:00`))}</td>
                        <td className="text-right tabular">{num.format(d.impressions)}</td>
                        <td className="text-right tabular">{num.format(d.clicks)}</td>
                        <td className="text-right tabular">{num.format(Math.round(d.conversions))}</td>
                        <td className="text-right tabular">{formatMoney(d.spend, r.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </GlassPanel>

          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={`${r.status === "paused" ? "Resume" : "Pause"} "${r.name}"?`}
            description={r.status === "paused" ? `It starts serving again on ${label} and spends its budget.` : `It stops serving on ${label} until you resume it. Nothing is deleted.`}
            confirmLabel={r.status === "paused" ? "Resume" : "Pause"}
            variant="default"
            pending={toggle.isPending}
            onConfirm={() => toggle.mutate()}
          />
          <ConfirmDialog
            open={ending}
            onOpenChange={setEnding}
            title={`End "${r.name}" for good?`}
            description={`It stops on ${label} and cannot be switched back on; its results stay in your reports. To stop it for a while instead, use Pause. Once it has ended, its archived videos can be deleted forever.`}
            confirmLabel="End campaign"
            pending={end.isPending}
            onConfirm={() => end.mutate()}
          />
        </>
      )}
    </div>
  );
}
