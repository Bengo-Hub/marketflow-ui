"use client";

import type { DataTableColumn } from "@bengo-hub/shared-ui-lib/data-table";
import { ListTable, StatCard, humanize } from "@/components/ui-kit";
import type { AIUseKind, AIUsePlan, AIUseReport } from "@/lib/api/platform-costs";
import { formatMargin } from "@/lib/platform-costs";

const nf = new Intl.NumberFormat("en-KE");
const kes = (n: number) => `KES ${n.toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

/** A margin with its flag: under the floor reads as a warning. */
function Margin({ margin, below }: { margin: number | null; below: boolean }) {
  return <span className={`tabular ${below ? "font-semibold text-destructive" : ""}`}>{formatMargin(margin)}{below ? " (under the floor)" : ""}</span>;
}

const kindColumns: DataTableColumn<AIUseKind>[] = [
  { key: "kind", header: "Use", render: (r) => <span className="font-medium">{humanize(r.kind)}{r.free ? " (free to the business)" : ""}</span> },
  { key: "units", header: "Units", render: (r) => <span className="tabular">{nf.format(r.units)}</span> },
  { key: "cost", header: "AI cost", render: (r) => <span className="tabular">{kes(r.cost_kes)}</span> },
  { key: "unit", header: "Cost of one", render: (r) => <span className="tabular">{r.unit_cost_kes ? kes(r.unit_cost_kes) : "-"}</span> },
  { key: "revenue", header: "Charged for one", render: (r) => <span className="tabular">{r.unit_revenue_kes ? kes(r.unit_revenue_kes) : "-"}</span> },
  { key: "margin", header: "Margin", render: (r) => <Margin margin={r.margin} below={r.below_floor} /> },
];

const planColumns: DataTableColumn<AIUsePlan>[] = [
  { key: "code", header: "Plan", render: (r) => <span className="font-medium">{humanize(r.code.replace(/^MARKETFLOW_/, "").toLowerCase())}</span> },
  { key: "price", header: "Price a month", render: (r) => <span className="tabular">{kes(r.price_kes)}</span> },
  { key: "credits", header: "Credits included", render: (r) => <span className="tabular">{nf.format(r.included_credits)}</span> },
  { key: "budget", header: "Free-use budget", render: (r) => <span className="tabular">{kes(r.free_budget_kes)}</span> },
  { key: "worst", header: "Most AI can cost", render: (r) => <span className="tabular">{kes(r.worst_case_cost_kes)}</span> },
  { key: "margin", header: "Margin at worst", render: (r) => <Margin margin={r.margin} below={r.below_floor} /> },
];

/** The cost report's AI use section: what AI really cost, per kind of use and per plan. */
export function AIUsePanel({ ai }: { ai: AIUseReport }) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-base font-semibold">AI use (chat, team, help, scripts and media)</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="AI cost this month" value={kes(ai.cost_kes)} hint={`${nf.format(ai.tenants)} businesses`} />
        <StatCard label="Free use" value={kes(ai.free_cost_kes)} hint="Free chat turns and help, no credits" />
        <StatCard label="Most free use, one business" value={kes(ai.max_free_cost_kes_one_tenant)} hint="Free turns stop at the plan's free-use budget" />
      </div>
      <ListTable<AIUseKind> columns={kindColumns} rows={ai.kinds} rowKey={(r) => r.kind} />
      <h3 className="font-display text-sm font-semibold">Plans at their worst case</h3>
      <ListTable<AIUsePlan> columns={planColumns} rows={ai.plans} rowKey={(r) => r.code} />
      {ai.notes && ai.notes.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          {ai.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
