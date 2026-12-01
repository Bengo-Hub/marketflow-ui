"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ExternalLink, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, GlassPanel, ToneBadge } from "@/components/ui-kit";
import type { Tone } from "@/components/ui-kit/status-badge";
import { apiErrorMessage } from "@/lib/api/errors";
import { formatMoney } from "@/lib/money";
import {
  budgetProblems,
  campaignBudgetApi,
  changeOf,
  formOf,
  minCap,
  raisesSpend,
  spentShare,
  type BudgetForm,
  type BudgetRecord,
  type CampaignBudget,
} from "@/lib/api/campaign-budget";

const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (d?: string) => (d ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${d}T12:00:00`)) : "No end date");

const recTone = (r: BudgetRecord): Tone =>
  r.status === "applied" ? "success" : r.status === "pending" || r.status === "applying" ? "warning" : r.status === "failed" ? "danger" : "neutral";

const STATUS: Record<string, string> = {
  pending: "Waits for approval",
  applying: "Applying",
  applied: "Applied",
  undone: "Undone",
  dismissed: "Not approved",
  failed: "Not accepted",
};

/**
 * "Budget and end date" on a running campaign's page (plan section O): the daily budget, the total
 * limit (and whether the platform or MarketFlow holds it), the spend so far and the end date.
 * Lowering a budget or limit, or ending earlier, applies at once with Undo; anything that can
 * raise spend waits for Approve here or on WhatsApp and never goes over the Run ads cap.
 */
export function BudgetCard({ platform, accountId, campaignId, campaignName, canEdit }: {
  platform: string;
  accountId: string;
  campaignId: string;
  campaignName: string;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const key = ["campaign-budget", platform, accountId, campaignId];
  const q = useQuery({ queryKey: key, queryFn: () => campaignBudgetApi.get(platform, accountId, campaignId) });
  const [form, setForm] = useState<BudgetForm | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key });
    void qc.invalidateQueries({ queryKey: ["ad-campaign"] });
  };
  const save = useMutation({
    mutationFn: (b: CampaignBudget) => campaignBudgetApi.change(platform, accountId, campaignId, { ...changeOf(b, form ?? formOf(b)), campaign_name: campaignName }),
    onMutate: () => setProblems([]),
    onSuccess: (r) => {
      setForm(null);
      if (r.applied && r.pending) toast.success("Lower values applied; the rest waits for approval");
      else if (r.pending) toast.success("Sent for approval. Nothing changes until it is approved.");
      else toast.success("Applied. You can undo it below.");
      refresh();
    },
    onError: (e) => {
      const p = budgetProblems(e);
      if (p.length) setProblems(p);
      else toast.error(apiErrorMessage(e, "The platform did not accept the change"));
    },
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "dismiss" | "undo" }) => campaignBudgetApi.act(id, action),
    onSuccess: (r) => {
      toast.success(r.status === "undone" ? "Undone" : r.status === "dismissed" ? "Not approved; nothing changed" : "Approved and applied");
      refresh();
    },
    onError: (e) => {
      const p = budgetProblems(e);
      toast.error(p.length ? p.join(" ") : apiErrorMessage(e, "The platform did not accept it"));
      refresh();
    },
  });

  if (q.isLoading) return <div className="glass h-40 animate-pulse rounded-[1.25rem]" />;
  if (q.isError || !q.data)
    return (
      <GlassPanel title="Budget and end date">
        <p className="text-sm text-muted-foreground">{apiErrorMessage(q.error, "The budget could not be read from the platform just now.")}</p>
      </GlassPanel>
    );
  const b = q.data.budget;
  const f = form ?? formOf(b);
  const change = changeOf(b, f);
  const changed = Object.keys(change).length > 0;
  const waits = raisesSpend(b, change);
  const holder = (by?: string) => (by === "marketflow" ? "Held by MarketFlow" : "Held by the platform");
  const editable = canEdit && (b.can.daily || b.can.cap || b.can.end);
  const share = spentShare(b);

  return (
    <GlassPanel
      title="Budget and end date"
      description={`In the ad account's currency (${b.currency}). End dates are in ${b.time_zone.replace("_", " ")}.`}
      actions={b.manage_url ? (
        <a href={b.manage_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          Open in the platform <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : undefined}
    >
      <dl className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-border p-3">
          <dt className="text-xs text-muted-foreground">Daily budget</dt>
          <dd className="mt-1 font-display text-lg font-semibold tabular">{b.mode === "daily" && b.daily ? formatMoney(b.daily, b.currency) : b.mode === "total" ? "Lifetime budget" : "Per ad set"}</dd>
        </div>
        <div className="rounded-2xl border border-border p-3">
          <dt className="text-xs text-muted-foreground">Total limit</dt>
          <dd className="mt-1 font-display text-lg font-semibold tabular">{b.cap ? formatMoney(b.cap, b.currency) : "None"}</dd>
          {b.cap ? <p className="mt-0.5 text-xs text-muted-foreground">{holder(b.cap_by)}</p> : null}
        </div>
        <div className="rounded-2xl border border-border p-3">
          <dt className="text-xs text-muted-foreground">Spent so far</dt>
          <dd className="mt-1 font-display text-lg font-semibold tabular">{b.spend_known ? formatMoney(b.spent, b.currency) : "Not readable yet"}</dd>
          {b.cap ? (
            <div className="mt-1.5 h-1.5 rounded-full bg-muted" role="progressbar" aria-label="Share of the limit spent" aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-1.5 rounded-full ${share >= 90 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${share}%` }} />
            </div>
          ) : null}
        </div>
        <div className="rounded-2xl border border-border p-3">
          <dt className="text-xs text-muted-foreground">End date</dt>
          <dd className="mt-1 font-display text-lg font-semibold">{day(b.end_date)}</dd>
          {b.end_date ? <p className="mt-0.5 text-xs text-muted-foreground">{holder(b.end_by)}{b.platform_end ? `; the platform's own end is ${day(b.platform_end)}` : ""}</p> : null}
        </div>
      </dl>

      {b.cap_reached_at && (
        <p role="status" className="mt-3 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
          MarketFlow paused this campaign at your limit or end date on {when.format(new Date(b.cap_reached_at))}. Raise the limit or choose a later end to run it again.
        </p>
      )}

      {editable && (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (changed) save.mutate(b);
          }}
        >
          {b.can.daily && (
            <Field label={`Daily budget (${b.currency})`} htmlFor="bc-daily" hint={b.min_daily ? `At least ${formatMoney(b.min_daily, b.currency)} a day` : undefined}>
              <Input id="bc-daily" type="number" inputMode="decimal" min={b.min_daily || 0} step="0.01" value={f.daily} onChange={(e) => setForm({ ...f, daily: e.target.value })} />
            </Field>
          )}
          {b.can.cap && (
            <Field
              label={`Total limit (${b.currency})`}
              htmlFor="bc-cap"
              hint={`Above ${formatMoney(minCap(b), b.currency)} (what was spent${b.spend_floor > 1 ? `, plus ${Math.round((b.spend_floor - 1) * 100)}%` : ""}).${b.can.remove_cap ? " Clear it for no limit." : ""}`}
            >
              <Input id="bc-cap" type="number" inputMode="decimal" min={0} step="0.01" value={f.cap} placeholder="No limit" onChange={(e) => setForm({ ...f, cap: e.target.value })} />
            </Field>
          )}
          {b.can.end && (
            <Field label="Last day" htmlFor="bc-end" hint="Clear it to run until you pause it, where the platform allows.">
              <Input id="bc-end" type="date" min={b.today} value={f.end} onChange={(e) => setForm({ ...f, end: e.target.value })} />
            </Field>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
            <Button type="submit" disabled={!changed || save.isPending}>
              {waits ? "Send for approval" : "Apply now"}
            </Button>
            {form && (
              <Button type="button" variant="outline" onClick={() => { setForm(null); setProblems([]); }}>
                Cancel
              </Button>
            )}
            {changed && (
              <p className="text-xs text-muted-foreground">
                {waits
                  ? "This can raise spend, so it waits for an owner or admin to approve it here or on WhatsApp, within your Run ads cap."
                  : "This lowers spend, so it applies at once. You can undo it."}
              </p>
            )}
          </div>
          {problems.length > 0 && (
            <ul role="alert" className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm sm:col-span-3">
              {problems.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </form>
      )}

      {b.guided && b.steps && b.steps.length > 0 && (
        <div className="mt-4 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm">
          <p className="font-medium">Changing the budget in TikTok Ads Manager</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted-foreground">
            {b.steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
      )}

      {q.data.run_ads_cap ? (
        <p className="mt-3 text-xs text-muted-foreground">Your Run ads cap is {formatMoney(q.data.run_ads_cap, b.currency)}; a raise never lets this campaign spend more in all.</p>
      ) : null}
      {b.notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
          {b.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}

      {q.data.changes.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium">Budget changes</p>
          <ul className="mt-2 space-y-2">
            {q.data.changes.map((r) => (
              <li key={r.id} className="rounded-xl border border-border px-3 py-2.5 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.title}</p>
                    {r.points && r.points.length > 0 && (
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                        {r.points.map((p) => <li key={p}>{p}</li>)}
                      </ul>
                    )}
                    {r.error && <p className="mt-1 text-destructive">{r.error}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{when.format(new Date(r.at))}{r.by ? `, ${r.by}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ToneBadge tone={recTone(r)}>{STATUS[r.status] ?? r.status}</ToneBadge>
                    {canEdit && r.status === "pending" && (
                      <>
                        <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, action: "approve" })}>
                          <Check /> Approve
                        </Button>
                        <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, action: "dismiss" })}>
                          <X /> Not now
                        </Button>
                      </>
                    )}
                    {canEdit && r.can_undo && (
                      <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, action: "undo" })}>
                        <RotateCcw /> Undo
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </GlassPanel>
  );
}
