"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gauge, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, GlassPanel, PageHeader, ToneBadge } from "@/components/ui-kit";
import { tenantProfileApi } from "@/lib/api/tenant-profile";
import {
  FIELD_LABELS,
  NO_VALUE,
  OP_LABELS,
  describeRule,
  firstCondition,
  maxScore,
  scoringProblems,
  type LeadScoringResponse,
  type ScoringOp,
  type ScoringRule,
} from "@/lib/leads/lead-scoring";

/**
 * Lead scoring (owner, 2026-12-02): every new lead gets a score from 0 to 100 from these rules, and
 * 70 or more marks it qualified. MarketFlow's rules are the default every business inherits; saving
 * changes makes them the business's own, and Reset goes back to MarketFlow's.
 */
export default function LeadScoringSettingsPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const q = useQuery({ queryKey: ["lead-scoring", orgSlug], queryFn: tenantProfileApi.leadScoring, staleTime: 30_000 });
  if (q.error) return <ErrorState message="Could not load the lead scoring rules." onRetry={() => void q.refetch()} />;
  if (q.isLoading || !q.data) return <div className="glass mx-auto h-64 max-w-3xl animate-pulse rounded-[1.25rem]" aria-busy />;
  return <LeadScoringForm key={q.dataUpdatedAt} data={q.data} />;
}

function LeadScoringForm({ data }: { data: LeadScoringResponse }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const qc = useQueryClient();
  const [rules, setRules] = useState<ScoringRule[]>(data.rules);
  const done = (fresh: LeadScoringResponse) => qc.setQueryData(["lead-scoring", orgSlug], fresh);
  const save = useMutation({ mutationFn: tenantProfileApi.saveLeadScoring, onSuccess: done });
  const reset = useMutation({ mutationFn: tenantProfileApi.resetLeadScoring, onSuccess: done });
  const problems = scoringProblems(rules);
  const disabled = !data.can_edit;
  const changed = JSON.stringify(rules) !== JSON.stringify(data.rules);

  const update = (i: number, patch: Partial<ScoringRule>) => setRules((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const updateCondition = (i: number, patch: { field?: string; op?: ScoringOp; value?: string }) =>
    setRules((cur) =>
      cur.map((r, j) => {
        if (j !== i) return r;
        const c = { ...firstCondition(r), ...patch };
        if (NO_VALUE.includes(c.op)) delete c.value;
        if (c.op === "in" && typeof c.value === "string") c.value = c.value.split(",").map((s) => s.trim()).filter(Boolean);
        return { ...r, conditions: c };
      }),
    );
  const valueText = (r: ScoringRule) => {
    const v = firstCondition(r).value;
    return Array.isArray(v) ? v.join(", ") : `${v ?? ""}`;
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled && problems.length === 0) save.mutate(rules);
      }}
      className="mx-auto max-w-3xl space-y-6"
      noValidate
    >
      <PageHeader
        icon={<Gauge />}
        title="Lead scoring"
        description="Each new lead gets a score from 0 to 100 from these rules. A lead at 70 or more is marked qualified, so your warmest leads come first."
      />

      {disabled && (
        <p className="rounded-2xl border border-border bg-background/60 p-4 text-sm text-muted-foreground">
          Only the account owner or an admin can change the rules.
        </p>
      )}

      <GlassPanel
        title="Rules"
        description={
          data.inherited
            ? "You are using MarketFlow's rules. Change them to make them your own; Reset brings MarketFlow's back."
            : "These are your own rules. Reset to use MarketFlow's rules again."
        }
      >
        <div className="space-y-3 px-5 pb-5 pt-3">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <ToneBadge tone={data.inherited ? "info" : "neutral"}>{data.inherited ? "MarketFlow default" : "Your rules"}</ToneBadge>
            <span className="text-muted-foreground">Top score a lead can reach: {maxScore(rules)}</span>
          </p>
          {rules.length === 0 && <p className="text-sm text-muted-foreground">No rules: every lead scores 0.</p>}
          {rules.map((r, i) => {
            const c = firstCondition(r);
            return (
              <div key={i} className="grid gap-2 rounded-2xl border border-border/60 p-3 sm:grid-cols-[1.4fr_1fr_0.9fr_1fr_0.6fr_auto] sm:items-center">
                <Input aria-label={`Rule ${i + 1} name`} value={r.name} disabled={disabled} onChange={(e) => update(i, { name: e.target.value })} />
                <select
                  aria-label={`Rule ${i + 1} field`}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={c.field}
                  disabled={disabled}
                  onChange={(e) => updateCondition(i, { field: e.target.value })}
                >
                  {data.fields.map((f) => (
                    <option key={f} value={f}>{FIELD_LABELS[f] ?? f}</option>
                  ))}
                </select>
                <select
                  aria-label={`Rule ${i + 1} test`}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                  value={c.op}
                  disabled={disabled}
                  onChange={(e) => updateCondition(i, { op: e.target.value as ScoringOp })}
                >
                  {data.ops.map((o) => (
                    <option key={o} value={o}>{OP_LABELS[o] ?? o}</option>
                  ))}
                </select>
                <Input
                  aria-label={`Rule ${i + 1} value`}
                  placeholder={c.op === "in" ? "a, b, c" : "value"}
                  value={NO_VALUE.includes(c.op) ? "" : valueText(r)}
                  disabled={disabled || NO_VALUE.includes(c.op)}
                  onChange={(e) => updateCondition(i, { value: e.target.value })}
                />
                <Input
                  aria-label={`Rule ${i + 1} points`}
                  type="number"
                  min={-100}
                  max={100}
                  value={r.score_delta}
                  disabled={disabled}
                  onChange={(e) => update(i, { score_delta: Number(e.target.value) })}
                />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${r.name || `rule ${i + 1}`}`} disabled={disabled} onClick={() => setRules((cur) => cur.filter((_, j) => j !== i))}>
                  <Trash2 className="text-destructive" />
                </Button>
                <p className="text-xs text-muted-foreground sm:col-span-6">{describeRule(r)}</p>
              </div>
            );
          })}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || rules.length >= 50}
            onClick={() => setRules((cur) => [...cur, { name: "", conditions: { field: "phone", op: "exists" }, score_delta: 10 }])}
          >
            <Plus /> Add a rule
          </Button>
        </div>
      </GlassPanel>

      {problems.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {(save.error || reset.error) && <p className="text-sm text-destructive">The rules could not be saved. Check them and try again.</p>}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" disabled={disabled || data.inherited || reset.isPending} onClick={() => reset.mutate()}>
          <RotateCcw /> Use MarketFlow&apos;s rules
        </Button>
        <Button type="submit" disabled={disabled || !changed || problems.length > 0 || save.isPending}>
          <Save /> Save my rules
        </Button>
      </div>
    </form>
  );
}
