"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Activity as ActivityIcon } from "lucide-react";
import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { Button } from "@/components/ui/button";
import { CapsuleTabs, EmptyState, ListFilterBar, ListSelectFilter, ListTable, PageHeader, ToneBadge, humanize } from "@/components/ui-kit";
import { useActivities } from "@/hooks/use-activities";
import type { Activity } from "@/lib/api/activities";
import { LIST_PAGE_SIZE } from "@/lib/api/types";

const TYPES = ["note", "call", "email", "meeting", "whatsapp", "sms", "order", "payment", "pos_sale"] as const;
const typeLabel = (t: string) => (t === "sms" ? "SMS" : t === "pos_sale" ? "POS sale" : humanize(t));
const when = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

/** Everything that happened with leads, contacts and deals, newest first (GET /activities, tenant-wide). */
export default function ActivitiesPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const router = useRouter();
  const [type, setType] = useState<string>("");
  const [entity, setEntity] = useState<string>("all");
  const [page, setPage] = useState(1);
  const params: Record<string, string | number> = { page, limit: LIST_PAGE_SIZE };
  if (type) params.activity_type = type;
  if (entity !== "all") params.entity_type = entity;
  const q = useActivities(params);
  const rows = q.data?.data ?? [];
  const hasFilters = !!(type || entity !== "all");
  const reset = () => {
    setType("");
    setEntity("all");
    setPage(1);
  };

  const href = (t: string, id: string) =>
    t === "lead" ? `/${orgSlug}/leads/${id}` : t === "contact" ? `/${orgSlug}/contacts/${id}` : `/${orgSlug}/crm/deals?deal=${id}`;

  const columns: DataTableColumn<Activity>[] = [
    {
      key: "performed_at",
      header: "When",
      accessor: (a) => a.performed_at || a.created_at,
      render: (a) => <span className="whitespace-nowrap text-xs text-muted-foreground tabular">{when.format(new Date(a.performed_at || a.created_at))}</span>,
    },
    {
      key: "subject",
      header: "Activity",
      primary: true,
      accessor: (a) => a.subject || `${humanize(a.entity_type)} activity`,
      render: (a) => (
        <span className="block min-w-0 max-w-xl">
          <Link href={href(a.entity_type, a.entity_id)} className="text-sm font-semibold hover:text-primary" onClick={(e) => e.stopPropagation()}>
            {a.subject || `${humanize(a.entity_type)} activity`}
          </Link>
          {a.body && <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{a.body}</span>}
        </span>
      ),
    },
    {
      key: "activity_type",
      header: "Type",
      mobileAction: true,
      accessor: (a) => a.activity_type,
      render: (a) => (
        <span className="inline-flex flex-wrap gap-1.5">
          <ToneBadge tone="primary">{typeLabel(a.activity_type)}</ToneBadge>
          {a.direction && <ToneBadge>{humanize(a.direction)}</ToneBadge>}
        </span>
      ),
    },
    { key: "entity_type", header: "Record", accessor: (a) => a.entity_type, render: (a) => <span className="text-muted-foreground">{humanize(a.entity_type)}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader icon={<ActivityIcon />} title="Customer history" description="Calls, messages, notes, orders and payments across your leads, contacts and deals." />
      <div className="space-y-3">
        <CapsuleTabs
          label="Filter by record"
          value={entity}
          onChange={(v) => { setEntity(v); setPage(1); }}
          options={[{ value: "all", label: "Everything" }, { value: "lead", label: "Leads" }, { value: "contact", label: "Contacts" }, { value: "deal", label: "Deals" }]}
        />
        <ListFilterBar active={hasFilters} onClear={reset}>
          <ListSelectFilter options={TYPES.map((t) => ({ value: t, label: typeLabel(t) }))} value={type} onChange={(v) => { setType(v); setPage(1); }} placeholder="All types" />
        </ListFilterBar>
      </div>

      <ListTable<Activity>
        columns={columns}
        rows={rows}
        rowKey={(a) => a.id}
        loading={q.isLoading}
        error={q.isError}
        onRetry={() => void q.refetch()}
        storageKey="mf-activities-columns"
        onRowClick={(a) => router.push(href(a.entity_type, a.entity_id))}
        paging={{ page, limit: q.data?.limit || LIST_PAGE_SIZE, total: q.data?.total ?? 0, onPage: setPage }}
        emptyState={
          <EmptyState
            icon={<ActivityIcon />}
            title={hasFilters ? "Nothing matches these filters" : "Nothing here yet"}
            description={hasFilters ? "Change or clear the filters." : "Log a call or note from a lead, contact or deal, or wait for orders and messages to come in."}
            action={hasFilters ? <Button variant="outline" onClick={reset}>Clear filters</Button> : undefined}
          />
        }
      />
    </div>
  );
}
