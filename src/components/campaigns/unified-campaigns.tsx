"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, Eye, Megaphone, MoreHorizontal, Pause, Play, RefreshCw, Settings2, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CapsuleTabs, ConfirmDialog, EmptyState, ErrorState, StatusBadge, ToneBadge, humanize } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { campaignsApi, formatMoney } from "@/lib/api/campaigns";
import { AD_DAYS, AD_STATUSES, PLATFORM_LABEL, adCampaignsApi, rowHref, type AdCampaignRow } from "@/lib/api/ad-campaigns";

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const num = new Intl.NumberFormat();

/**
 * Every campaign of the business (owner 2026-11-29): each connected Google Ads, Meta and TikTok
 * ad account read live (reused for a while, with Refresh), and MarketFlow's own records. Filters
 * by platform and status; each row has the platform's Manage and public View links.
 */
export function UnifiedCampaigns({ orgSlug, isAdmin, restricted }: { orgSlug: string; isAdmin: boolean; restricted: boolean }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [days, setDays] = useState<number>(30);
  const [platform, setPlatform] = useState("all");
  const [status, setStatus] = useState("all");
  const [toggling, setToggling] = useState<AdCampaignRow | null>(null);
  const [ending, setEnding] = useState<AdCampaignRow | null>(null);
  const [purging, setPurging] = useState<AdCampaignRow | null>(null);
  const list = useQuery({ queryKey: ["ad-campaigns", orgSlug, days], queryFn: () => adCampaignsApi.list(days), staleTime: 60_000 });
  const refresh = useMutation({
    mutationFn: () => adCampaignsApi.list(days, true),
    onSuccess: (d) => qc.setQueryData(["ad-campaigns", orgSlug, days], d),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not read the platforms")),
  });
  const done = (msg: string) => {
    toast.success(msg);
    void qc.invalidateQueries({ queryKey: ["ad-campaigns"] });
    void qc.invalidateQueries({ queryKey: ["campaigns"] });
  };
  const toggle = useMutation({
    mutationFn: (r: AdCampaignRow) => adCampaignsApi.setActive(r.platform, r.account_id!, r.external_id!, r.status !== "active"),
    onSuccess: (_d, r) => {
      setToggling(null);
      done(r.status === "active" ? "Campaign paused on " + PLATFORM_LABEL[r.platform] : "Campaign resumed on " + PLATFORM_LABEL[r.platform]);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The platform did not accept the change")),
  });
  const end = useMutation({
    // The everyday delete marks a MarketFlow record completed (End campaign).
    mutationFn: (id: string) => campaignsApi.remove(id),
    onSuccess: () => {
      setEnding(null);
      done("Campaign ended");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not end the campaign")),
  });
  const purge = useMutation({
    mutationFn: (id: string) => campaignsApi.removePermanently(id),
    onSuccess: () => {
      setPurging(null);
      done("Campaign deleted for good");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the campaign")),
  });

  const data = list.data;
  const platforms = useMemo(() => {
    const set = new Set<string>(data?.platforms ?? []);
    for (const r of data?.data ?? []) set.add(r.platform);
    return [...set];
  }, [data]);
  const rows = (data?.data ?? []).filter((r) => (platform === "all" || r.platform === platform) && (status === "all" || r.status === status));
  const oldest = (data?.sources ?? []).map((s) => s.read_at).filter((t) => t && !t.startsWith("0001")).sort()[0];
  const failed = (data?.sources ?? []).filter((s) => s.error);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CapsuleTabs
          label="Platform"
          value={platform}
          onChange={setPlatform}
          options={[{ value: "all", label: "All platforms" }, ...platforms.map((p) => ({ value: p, label: PLATFORM_LABEL[p] ?? humanize(p) }))]}
        />
        <CapsuleTabs label="Period" value={String(days)} onChange={(v) => setDays(Number(v))} options={AD_DAYS.map((d) => ({ value: String(d), label: `${d} days` }))} />
      </div>
      <CapsuleTabs
        label="Status"
        value={status}
        onChange={setStatus}
        options={[{ value: "all", label: "All" }, ...AD_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]}
      />

      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-background/60 px-4 py-2.5 text-sm text-muted-foreground" role="status">
          <span>
            {oldest
              ? `Platform results read at ${timeFmt.format(new Date(oldest))} and reused for up to ${data.cache_minutes} minutes, to spare your ad accounts' limits.`
              : "Connect Google Ads, Meta or TikTok ad accounts in Settings, Integrations to see their campaigns here."}
          </span>
          {platforms.some((p) => p !== "marketflow") && (
            <Button size="sm" variant="outline" disabled={refresh.isPending} onClick={() => refresh.mutate()}>
              <RefreshCw className={refresh.isPending ? "animate-spin" : undefined} /> {refresh.isPending ? "Reading..." : "Refresh now"}
            </Button>
          )}
        </div>
      )}
      {failed.map((s) => (
        <p key={s.account_id} role="alert" className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          {PLATFORM_LABEL[s.platform]} ({s.account_name}): {s.error}
        </p>
      ))}

      <div className="glass overflow-hidden rounded-[1.25rem]">
        {list.isError && <ErrorState message="Could not load campaigns." onRetry={() => void list.refetch()} />}
        {list.isLoading && <div className="space-y-2 p-4" aria-busy>{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}</div>}
        {!list.isLoading && !list.isError && rows.length === 0 && (
          <EmptyState icon={<Megaphone />} title="No campaigns here" description="No campaign matches these filters. Campaigns from your connected ad accounts and the ones you create in MarketFlow show here." />
        )}
        {rows.length > 0 && (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const href = rowHref(orgSlug, r);
              const isLive = r.platform !== "marketflow" && !!r.account_id && !r.key.startsWith("marketflow:");
              return (
                <li key={r.key} className="flex flex-col gap-3 p-4 hover:bg-accent/30 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    {href ? (
                      <Link href={href} className="block truncate font-medium hover:text-primary">{r.name}</Link>
                    ) : (
                      <p className="truncate font-medium">{r.name}</p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={r.status} />
                      <ToneBadge>{PLATFORM_LABEL[r.platform] ?? humanize(r.platform)}</ToneBadge>
                      {r.made_in_marketflow && <ToneBadge tone="primary">Made in MarketFlow</ToneBadge>}
                      {r.objective && <ToneBadge tone="info">{r.objective}</ToneBadge>}
                      {r.daily_budget ? <span className="text-xs text-muted-foreground">{formatMoney(r.daily_budget, r.currency)} a day</span> : null}
                      {r.account_name && <span className="text-xs text-muted-foreground">{r.account_name}</span>}
                    </div>
                    {r.status_reasons && r.status_reasons.length > 0 && (
                      <p className="mt-1 text-xs text-warning">{r.status_reasons.join("; ")}</p>
                    )}
                  </div>
                  <dl className="grid grid-cols-5 gap-3 text-right text-sm lg:w-120">
                    <Stat label="Impressions" value={num.format(r.impressions)} />
                    <Stat label="Clicks" value={num.format(r.clicks)} />
                    <Stat label="Results" value={num.format(Math.round(r.conversions))} />
                    <Stat label="Spend" value={formatMoney(r.spend, r.currency)} />
                    <Stat label="Leads" value={num.format(r.leads)} />
                  </dl>
                  <div className="flex items-center gap-1">
                    {r.view_url && (
                      <a href={r.view_url} target="_blank" rel="noreferrer" title="Public page (safe to share)" className="inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent">
                        <Eye className="h-4 w-4" />
                        <span className="sr-only">View on {PLATFORM_LABEL[r.platform]}</span>
                      </a>
                    )}
                    {r.manage_url && (
                      <a href={r.manage_url} target="_blank" rel="noreferrer" title={`Manage in ${PLATFORM_LABEL[r.platform]}`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent">
                        <ExternalLink className="h-4 w-4" />
                        <span className="sr-only">Manage in {PLATFORM_LABEL[r.platform]}</span>
                      </a>
                    )}
                    {!restricted && (
                      <DropdownMenu>
                        <DropdownMenuTrigger aria-label={`Actions for ${r.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent">
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {href && (
                            <DropdownMenuItem onClick={() => router.push(href)}>
                              <Settings2 className="mr-2 h-4 w-4" /> Details
                            </DropdownMenuItem>
                          )}
                          {isLive && isAdmin && r.can_toggle && (r.status === "active" || r.status === "paused" || r.status === "not_delivering") && (
                            <DropdownMenuItem onClick={() => setToggling(r)}>
                              {r.status === "paused" ? <Play className="mr-2 h-4 w-4" /> : <Pause className="mr-2 h-4 w-4" />}
                              {r.status === "paused" ? "Resume" : "Pause"} on {PLATFORM_LABEL[r.platform]}
                            </DropdownMenuItem>
                          )}
                          {r.campaign_id && !isLive && r.status !== "completed" && (
                            <DropdownMenuItem className="text-destructive" onClick={() => setEnding(r)}>
                              <Square className="mr-2 h-4 w-4" /> End campaign
                            </DropdownMenuItem>
                          )}
                          {r.campaign_id && isAdmin && (
                            <DropdownMenuItem className="text-destructive" onClick={() => setPurging(r)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete MarketFlow record
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!toggling}
        onOpenChange={(o) => !o && setToggling(null)}
        title={`${toggling?.status === "paused" ? "Resume" : "Pause"} "${toggling?.name}"?`}
        description={
          toggling?.status === "paused"
            ? `The campaign starts serving again on ${PLATFORM_LABEL[toggling?.platform ?? ""]} and spends its budget.`
            : `The campaign stops serving on ${PLATFORM_LABEL[toggling?.platform ?? ""]} until you resume it. Nothing is deleted.`
        }
        confirmLabel={toggling?.status === "paused" ? "Resume" : "Pause"}
        variant="default"
        pending={toggle.isPending}
        onConfirm={() => toggling && toggle.mutate(toggling)}
      />
      <ConfirmDialog
        open={!!ending}
        onOpenChange={(o) => !o && setEnding(null)}
        title={`End "${ending?.name}"?`}
        description="The campaign is marked completed and stops counting as active. Its leads and results stay."
        confirmLabel="End campaign"
        pending={end.isPending}
        onConfirm={() => ending?.campaign_id && end.mutate(ending.campaign_id)}
      />
      <ConfirmDialog
        open={!!purging}
        onOpenChange={(o) => !o && setPurging(null)}
        title={`Delete MarketFlow's record of "${purging?.name}"?`}
        description="MarketFlow's record and its stored results are removed; its leads stay. A campaign running on Google, Meta or TikTok is not touched there. This cannot be undone."
        confirmLabel="Delete for good"
        pending={purge.isPending}
        onConfirm={() => purging?.campaign_id && purge.mutate(purging.campaign_id)}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="font-display font-semibold tabular">{value}</dd>
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
    </div>
  );
}
