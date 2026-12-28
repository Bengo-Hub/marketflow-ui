"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ExternalLink, Eye, Megaphone, MoreHorizontal, Pause, Play, RefreshCw, Settings2, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { DataTableColumn, SortState } from "@bengo-hub/shared-ui-lib/data-table";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { CapsuleTabs, ConfirmDialog, EmptyState, ListFilterBar, ListSearchInput, ListSelectFilter, ListTable, StatusBadge, ToneBadge, humanize } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { campaignsApi, formatMoney } from "@/lib/api/campaigns";
import { LIST_PAGE_SIZE } from "@/lib/api/types";
import { AD_DAYS, AD_DELETING, AD_STATUSES, PLATFORM_LABEL, adCampaignsApi, pageAdCampaigns, rowHref, type AdCampaignRow } from "@/lib/api/ad-campaigns";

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
  const [made, setMade] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const [toggling, setToggling] = useState<AdCampaignRow | null>(null);
  const [ending, setEnding] = useState<AdCampaignRow | null>(null);
  const [purging, setPurging] = useState<AdCampaignRow | null>(null);
  const [deleting, setDeleting] = useState<AdCampaignRow | null>(null);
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
  const del = useMutation({
    mutationFn: (r: AdCampaignRow) => adCampaignsApi.remove(r.platform, r.account_id!, r.external_id!, r.name),
    onSuccess: (d, r) => {
      setDeleting(null);
      // A campaign the platform kept was not deleted, so it must not be reported as deleted.
      if (d?.kept) toast.warning(d.message || `${PLATFORM_LABEL[r.platform]} did not delete the campaign`, { duration: 15_000 });
      else done(`Campaign deleted on ${PLATFORM_LABEL[r.platform]} and in MarketFlow`);
      // The platform list is cached; read it again so the row shows what the platform has now.
      refresh.mutate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The platform did not delete the campaign")),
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
  // The merged list comes whole (read from the platforms and cached), so it is paged here.
  const paged = pageAdCampaigns(data?.data ?? [], { platform, status, q: search.term, made }, sort, page, LIST_PAGE_SIZE);
  const rows = paged.data;
  const hasFilters = !!(search.term || platform !== "all" || status !== "all" || made);
  const reset = () => {
    setPlatform("all");
    setStatus("all");
    setMade("");
    search.clear();
    setPage(1);
  };
  const set = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };

  const columns: DataTableColumn<AdCampaignRow>[] = [
    {
      key: "name",
      header: "Campaign",
      primary: true,
      sortable: true,
      accessor: (r) => r.name,
      render: (r) => {
        const href = rowHref(orgSlug, r);
        return (
          <span className="block min-w-0 max-w-md">
            {href ? (
              <Link href={href} className="block truncate font-medium hover:text-primary" onClick={(e) => e.stopPropagation()}>{r.name}</Link>
            ) : (
              <span className="block truncate font-medium">{r.name}</span>
            )}
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              {r.made_in_marketflow && <ToneBadge tone="primary">Made in MarketFlow</ToneBadge>}
              {r.objective && <ToneBadge tone="info">{r.objective}</ToneBadge>}
              {r.daily_budget ? <span className="text-xs text-muted-foreground">{formatMoney(r.daily_budget, r.currency)} a day</span> : null}
              {r.account_name && <span className="text-xs text-muted-foreground">{r.account_name}</span>}
            </span>
            {r.status_reasons && r.status_reasons.length > 0 && <span className="mt-1 block text-xs text-warning">{r.status_reasons.join("; ")}</span>}
          </span>
        );
      },
    },
    { key: "platform", header: "Platform", sortable: true, accessor: (r) => PLATFORM_LABEL[r.platform] ?? r.platform, render: (r) => <ToneBadge>{PLATFORM_LABEL[r.platform] ?? humanize(r.platform)}</ToneBadge> },
    { key: "status", header: "Status", sortable: true, accessor: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
    { key: "impressions", header: "Impressions", align: "right", sortable: true, hideBelow: "xl", accessor: (r) => r.impressions, render: (r) => <span className="tabular">{num.format(r.impressions)}</span> },
    { key: "clicks", header: "Clicks", align: "right", sortable: true, hideBelow: "lg", accessor: (r) => r.clicks, render: (r) => <span className="tabular">{num.format(r.clicks)}</span> },
    { key: "conversions", header: "Results", align: "right", sortable: true, hideBelow: "lg", accessor: (r) => r.conversions, render: (r) => <span className="tabular">{num.format(Math.round(r.conversions))}</span> },
    { key: "spend", header: "Spend", align: "right", sortable: true, accessor: (r) => r.spend, render: (r) => <span className="tabular">{formatMoney(r.spend, r.currency)}</span> },
    { key: "leads", header: "Leads", align: "right", sortable: true, accessor: (r) => r.leads, render: (r) => <span className="font-semibold tabular">{num.format(r.leads)}</span> },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      mobileAction: true,
      exportable: false,
      render: (r) => {
        const href = rowHref(orgSlug, r);
        const isLive = r.platform !== "marketflow" && !!r.account_id && !r.key.startsWith("marketflow:");
        return (
          <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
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
                  {isLive && isAdmin && r.account_id && r.external_id && r.status !== "removed" && (
                    <DropdownMenuItem className="text-destructive" onClick={() => setDeleting(r)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete on {PLATFORM_LABEL[r.platform]}
                    </DropdownMenuItem>
                  )}
                  {r.campaign_id && isAdmin && !isLive && (
                    <DropdownMenuItem className="text-destructive" onClick={() => setPurging(r)}>
                      <Trash2 className="mr-2 h-4 w-4" /> Delete MarketFlow record
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </span>
        );
      },
    },
  ];
  const oldest = (data?.sources ?? []).map((s) => s.read_at).filter((t) => t && !t.startsWith("0001")).sort()[0];
  const failed = (data?.sources ?? []).filter((s) => s.error);
  const beingDeleted = (data?.data ?? []).filter((r) => r.status === AD_DELETING).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <CapsuleTabs
          label="Platform"
          value={platform}
          onChange={set(setPlatform)}
          options={[{ value: "all", label: "All platforms" }, ...platforms.map((p) => ({ value: p, label: PLATFORM_LABEL[p] ?? humanize(p) }))]}
        />
        <CapsuleTabs label="Period" value={String(days)} onChange={(v) => { setDays(Number(v)); setPage(1); }} options={AD_DAYS.map((d) => ({ value: String(d), label: `${d} days` }))} />
      </div>
      <CapsuleTabs
        label="Status"
        value={status}
        onChange={set(setStatus)}
        options={[
          { value: "all", label: "All" },
          ...AD_STATUSES.filter((s) => s !== AD_DELETING || beingDeleted > 0 || status === s).map((s) => ({ value: s, label: s === AD_DELETING ? "Being deleted" : humanize(s) })),
        ]}
      />
      <ListFilterBar active={hasFilters} onClear={reset}>
        <ListSearchInput search={search} label="Search campaigns" placeholder="Search name, account or goal" />
        <ListSelectFilter
          options={[{ value: "yes", label: "Made in MarketFlow" }, { value: "no", label: "Made on the platform" }]}
          value={made}
          onChange={set(setMade)}
          placeholder="Made anywhere"
        />
      </ListFilterBar>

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
      {beingDeleted > 0 && status !== AD_DELETING && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-background/60 px-4 py-2.5 text-sm text-muted-foreground" role="status">
          <span>
            {beingDeleted === 1 ? "1 campaign is" : `${beingDeleted} campaigns are`} waiting to be deleted by the platform. MarketFlow keeps asking until they are gone, and they spend nothing.
          </span>
          <Button size="sm" variant="outline" onClick={() => set(setStatus)(AD_DELETING)}>Show</Button>
        </div>
      )}
      {failed.map((s) => (
        <p key={s.account_id} role="alert" className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          {PLATFORM_LABEL[s.platform]} ({s.account_name}): {s.error}
        </p>
      ))}

      <ListTable<AdCampaignRow>
        columns={columns}
        rows={rows}
        rowKey={(r) => r.key}
        loading={list.isLoading}
        error={list.isError}
        onRetry={() => void list.refetch()}
        storageKey="mf-campaigns-columns"
        sort={sort}
        onSortChange={(s) => { setSort(s); setPage(1); }}
        onRowClick={(r) => {
          const href = rowHref(orgSlug, r);
          if (href) router.push(href);
        }}
        paging={{ page: paged.page, limit: LIST_PAGE_SIZE, total: paged.total, onPage: setPage }}
        emptyState={
          <EmptyState
            icon={<Megaphone />}
            title="No campaigns here"
            description="No campaign matches these filters. Campaigns from your connected ad accounts and the ones you create in MarketFlow show here."
            action={hasFilters ? <Button variant="outline" onClick={reset}>Clear filters</Button> : undefined}
          />
        }
      />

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
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.name}" on ${PLATFORM_LABEL[deleting?.platform ?? ""]}?`}
        description={`The campaign is deleted on ${PLATFORM_LABEL[deleting?.platform ?? ""]} with its ad sets and ads, and MarketFlow's record goes too. Its leads stay. This cannot be undone; Pause keeps it instead.`}
        confirmLabel="Delete for good"
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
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
