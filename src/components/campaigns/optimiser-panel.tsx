"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, RefreshCw, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import type { Tone } from "@/components/ui-kit/status-badge";
import { apiErrorMessage } from "@/lib/api/errors";
import { CHANGE_LABEL, optimiserApi, type OptimiserChange } from "@/lib/api/optimiser";

const when = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const tone = (c: OptimiserChange): Tone =>
  c.status === "applied" || c.status === "approved" ? "success" : c.status === "pending" ? "warning" : c.status === "failed" ? "danger" : "neutral";

/**
 * What MarketFlow changed on this campaign by itself (free improvements, each with Undo) and what
 * waits for the owner. Anything that changes spend is never applied without Approve.
 */
export function OptimiserPanel({ accountId, campaignId }: { accountId: string; campaignId: string }) {
  const qc = useQueryClient();
  const key = ["ads-optimise", accountId, campaignId];
  const q = useQuery({ queryKey: key, queryFn: () => optimiserApi.log({ account_id: accountId, campaign_id: campaignId }) });
  // Account-wide changes (placement exclusions, conversions) carry no campaign; they show here too.
  const account = useQuery({ queryKey: ["ads-optimise", accountId], queryFn: () => optimiserApi.log({ account_id: accountId }) });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "undo" | "approve" | "dismiss" }) => optimiserApi.act(id, action),
    onSuccess: (c) => {
      toast.success(c.status === "undone" ? "Undone" : c.status === "dismissed" ? "Dismissed" : "Applied");
      void qc.invalidateQueries({ queryKey: ["ads-optimise", accountId] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "The platform did not accept it")),
  });
  const run = useMutation({
    mutationFn: () => optimiserApi.runNow(accountId),
    onSuccess: (r) => {
      if (r.error) toast.warning(`Checked, with a problem: ${r.error}`);
      else toast.success("Checked. Free improvements are applied and listed below.");
      void qc.invalidateQueries({ queryKey: ["ads-optimise", accountId] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not check now")),
  });
  const seen = new Set<string>();
  const rows = [...(q.data?.changes ?? []), ...(account.data?.changes ?? []).filter((c) => !c.campaign_id)].filter((c) => {
    if (seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
  const pending = rows.filter((c) => c.status === "pending");
  const done = rows.filter((c) => c.status !== "pending");
  const canManage = q.data?.can_manage ?? false;

  const item = (c: OptimiserChange) => (
    <li key={c.id} className="rounded-xl border border-border px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{c.title}</p>
          {c.points && c.points.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
              {c.points.slice(0, 12).map((p) => (
                <li key={p} className="wrap-break-word">{p}</li>
              ))}
            </ul>
          )}
          {c.error && <p className="mt-1 text-destructive">{c.error}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            {when.format(new Date(c.at))}
            {c.by ? `, ${c.by}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {c.changes_spend && <ToneBadge tone="warning">Changes spend</ToneBadge>}
          <ToneBadge tone={tone(c)}>{CHANGE_LABEL[c.status] ?? c.status}</ToneBadge>
          {canManage && c.can_undo && (
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "undo" })}>
              <RotateCcw /> Undo
            </Button>
          )}
          {canManage && c.status === "pending" && (
            <>
              <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "approve" })}>
                <Check /> Approve
              </Button>
              <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: c.id, action: "dismiss" })}>
                <X /> Dismiss
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );

  return (
    <GlassPanel
      title="Automatic improvements"
      description="MarketFlow applies free improvements on its own (texts, videos, Google's automatic assets, a lead page, a lead form, better placements) and lists them here with Undo. Anything that changes what you spend waits for your approval."
      actions={
        canManage ? (
          <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>
            <RefreshCw /> {run.isPending ? "Checking..." : "Check now"}
          </Button>
        ) : undefined
      }
    >
      {(q.isLoading || account.isLoading) && <div className="h-16 animate-pulse rounded-xl bg-muted/50" />}
      {q.isError && <p className="text-sm text-destructive">{apiErrorMessage(q.error, "Could not load the improvements")}</p>}
      {q.isSuccess && rows.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet. MarketFlow checks this campaign once a day.</p>}
      {pending.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Waiting for your approval</p>
          <ul className="space-y-2">{pending.map(item)}</ul>
        </div>
      )}
      {done.length > 0 && (
        <div className={pending.length > 0 ? "mt-4 space-y-2" : "space-y-2"}>
          <p className="text-sm font-medium">Done</p>
          <ul className="space-y-2">{done.map(item)}</ul>
        </div>
      )}
    </GlassPanel>
  );
}
