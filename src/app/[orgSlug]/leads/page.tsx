"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Download, Loader2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { SearchableCombobox } from "@bengo-hub/shared-ui-lib/combobox";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { CapsuleTabs, EmptyState, ListSearchInput, ListTable, PageHeader, StatusBadge, ToneBadge, humanize } from "@/components/ui-kit";
import { ExistingCustomerBadge } from "@/components/crm/existing-customer-badge";
import { useDashboard } from "@/hooks/use-analytics";
import { useDebouncedSearch } from "@bengo-hub/shared-ui-lib/search";
import { useLeads } from "@/hooks/use-leads";
import { useAdminLocked, useIsRestricted } from "@/hooks/use-access";
import { apiErrorMessage } from "@/lib/api/errors";
import { LEAD_STATUSES, leadName, leadsApi, type Lead, type LeadFilters } from "@/lib/api/leads";
import { datedFilename, saveBlob } from "@/lib/download";
import { leadAdSource } from "@/lib/leads/ad-source";
import { uncontactedFor } from "@/lib/leads/lead-response-settings";

const dateFmt = new Intl.DateTimeFormat("en-KE", { day: "numeric", month: "short", year: "numeric" });

export default function LeadsPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  // The reminder emails link to ?status=new, the leads still waiting for a reply.
  const initialStatus = useSearchParams().get("status");
  const [status, setStatus] = useState<string>(
    initialStatus && (LEAD_STATUSES as readonly string[]).includes(initialStatus) ? initialStatus : "all",
  );
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const restricted = useIsRestricted();
  const locked = useAdminLocked();
  // Shared debounced search: one request after the pause, Enter searches at once.
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const q = search.term;

  const filters: LeadFilters = useMemo(() => ({ q, status, source, from, to }), [q, status, source, from, to]);
  const leads = useLeads(filters, page);
  // Source choices come from the sources leads actually arrived from (last 90 days).
  const sources = useDashboard(90);
  const sourceOptions = (sources.data?.by_source ?? []).filter((s) => s.source !== "other").map((s) => ({ value: s.source, label: humanize(s.source) }));

  const rows = leads.data?.data ?? [];
  const total = leads.data?.total ?? 0;
  const hasFilters = !!(q || status !== "all" || source || from || to);
  const reset = () => {
    setStatus("all");
    setSource("");
    search.clear();
    setFrom("");
    setTo("");
    setPage(1);
  };
  const set = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  // Filters run on the server (search, status, source and dates), so columns only render.
  const columns: DataTableColumn<Lead>[] = [
    {
      key: "name",
      header: "Lead",
      primary: true,
      accessor: (l) => leadName(l),
      render: (l) => (
        <Link href={`/${orgSlug}/leads/${l.id}`} className="font-medium text-foreground hover:text-primary" onClick={(e) => e.stopPropagation()}>
          {leadName(l)}
          <span className="block text-xs font-normal text-muted-foreground">{[l.email, l.phone].filter(Boolean).join("  ") || "No contact details"}</span>
          <ExistingCustomerBadge meta={l.metadata} className="mt-1" />
        </Link>
      ),
    },
    {
      key: "source",
      header: "Source",
      accessor: (l) => l.source,
      render: (l) => (
        <span>
          <ToneBadge>{humanize(l.source)}</ToneBadge>
          {l.utm_campaign && <span className="mt-1 block truncate text-xs text-muted-foreground">Campaign: {l.utm_campaign}</span>}
          {leadAdSource(l) &&
            (l.campaign_id ? (
              <Link
                href={`/${orgSlug}/campaigns/${l.campaign_id}`}
                className="mt-1 block truncate text-xs text-primary hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                {leadAdSource(l)}
              </Link>
            ) : (
              <span className="mt-1 block truncate text-xs text-muted-foreground">{leadAdSource(l)}</span>
            ))}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      accessor: (l) => l.status,
      render: (l) => (
        <span className="inline-flex flex-wrap gap-1.5">
          <StatusBadge status={l.status} />
          {uncontactedFor(l.status, l.created_at) && (
            <ToneBadge tone="warning">
              <span title="No one has contacted this lead yet">Uncontacted for {uncontactedFor(l.status, l.created_at)}</span>
            </ToneBadge>
          )}
          {l.lead_type === "recruit" && <ToneBadge tone="primary">Recruit</ToneBadge>}
        </span>
      ),
    },
    { key: "score", header: "Score", align: "right", mobileAction: true, accessor: (l) => l.score, render: (l) => <span className="font-semibold tabular">{l.score}</span> },
    { key: "created_at", header: "Received", accessor: (l) => l.created_at, render: (l) => <span className="text-muted-foreground tabular">{dateFmt.format(new Date(l.created_at))}</span> },
  ];

  async function exportAs(format: "csv" | "pdf" | "xlsx") {
    setExporting(true);
    try {
      saveBlob(await leadsApi.exportAs(filters, format), datedFilename("leads", format));
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export leads"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Users />}
        title="Leads"
        description={leads.isLoading ? "Loading..." : `${total.toLocaleString()} ${hasFilters ? "matching" : "in total"}`}
        actions={
          // Export is an admin's (and closed to the app reviewer).
          restricted || locked ? undefined : (
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={exporting || total === 0}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 text-sm font-medium hover:bg-accent disabled:opacity-60"
              >
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {exporting ? "Preparing..." : "Export"}
                <ChevronDown className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void exportAs("pdf")}>PDF document</DropdownMenuItem>
                <DropdownMenuItem onClick={() => void exportAs("xlsx")}>Excel workbook</DropdownMenuItem>
                <DropdownMenuItem onClick={() => void exportAs("csv")}>CSV file (every lead)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />

      <div className="space-y-3">
        <CapsuleTabs
          label="Filter leads by status"
          value={status}
          onChange={set(setStatus)}
          options={[{ value: "all", label: "All" }, ...LEAD_STATUSES.map((s) => ({ value: s, label: humanize(s) }))]}
        />
        <div className="flex flex-wrap items-end gap-3">
          <ListSearchInput search={search} label="Search leads" placeholder="Search name, email or phone" />
          <div className="w-full sm:w-48">
            <SearchableCombobox
              options={sourceOptions}
              value={source}
              onChange={(v: string) => set(setSource)(v)}
              placeholder="Any source"
              clearable
            />
          </div>
          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto">
            <label className="text-xs font-medium text-muted-foreground">
              From
              <Input type="date" className="mt-1 sm:w-40" value={from} max={to || undefined} onChange={(e) => set(setFrom)(e.target.value)} />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              To
              <Input type="date" className="mt-1 sm:w-40" value={to} min={from || undefined} onChange={(e) => set(setTo)(e.target.value)} />
            </label>
          </div>
          {hasFilters && (
            <Button variant="ghost" onClick={reset}>
              <X />
              Clear
            </Button>
          )}
        </div>
      </div>

      <ListTable<Lead>
        columns={columns}
        rows={rows}
        rowKey={(l) => l.id}
        loading={leads.isLoading}
        error={leads.isError}
        onRetry={() => void leads.refetch()}
        storageKey="mf-leads-columns"
        onRowClick={(l) => router.push(`/${orgSlug}/leads/${l.id}`)}
        paging={{ page, limit: leads.data?.limit || 20, total, onPage: setPage }}
        emptyState={
          <EmptyState
            icon={<Users />}
            title={hasFilters ? "No leads match these filters" : "No leads yet"}
            description={hasFilters ? "Change or clear the filters." : "People who write to you from your public page, lead pages, chat and ad forms show up here."}
            action={hasFilters ? <Button variant="outline" onClick={reset}>Clear filters</Button> : undefined}
          />
        }
      />
    </div>
  );
}
