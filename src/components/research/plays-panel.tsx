"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { GlassPanel, ToneBadge } from "@/components/ui-kit";
import { apiError, marketingOsApi, type MarketResearch, type Play } from "@/lib/api/marketing-os";
import { UseInAd } from "./use-in-ad";

const STATUS: Record<Play["status"], { label: string; tone: "neutral" | "info" | "success" | "danger" }> = {
  proposed: { label: "To try", tone: "neutral" },
  running: { label: "Being tested", tone: "info" },
  won: { label: "Works for you", tone: "success" },
  lost: { label: "Did not work", tone: "danger" },
  retired: { label: "Off", tone: "neutral" },
};

const isOpen = (p: Play) => p.status !== "lost" && p.status !== "retired";

const uses = (n: number) => (n === 1 ? "1 video or poster follows it." : `${n} videos and posters follow it.`);

function playDraft(p: Play) {
  const format = p.format === "image" ? "poster" : "30 second vertical video ad";
  return `Make a ${format} for my business. ${p.better} Use only true facts from my business details.`;
}

function PlayRow({ play, orgSlug }: { play: Play; orgSlug: string }) {
  const qc = useQueryClient();
  const open = isOpen(play);
  const set = useMutation({
    mutationFn: () => marketingOsApi.setPlay(play.id, !open),
    onSuccess: (plays) => {
      qc.setQueryData<MarketResearch>(["market-research", orgSlug], (old) => (old ? { ...old, plays } : old));
      toast.success(open ? "Turned off. Your team no longer uses it." : "Back on the list. Your team tries it again.");
    },
    onError: (e) => toast.error(apiError(e, "Could not save your choice")),
  });
  const status = STATUS[play.status] ?? STATUS.proposed;
  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-1 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <ToneBadge tone={status.tone}>{status.label}</ToneBadge>
          {play.results && <span className="font-medium">{play.results}</span>}
        </div>
        <p>{play.better}</p>
        <p className="text-muted-foreground">
          {play.works} {play.proof}
        </p>
        {play.gap && <p className="text-muted-foreground">{play.gap}</p>}
        {(play.uses ?? 0) > 0 && <p className="text-xs text-muted-foreground">{uses(play.uses ?? 0)}</p>}
        {play.reason && <p className="text-xs text-muted-foreground">{play.reason}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        {open && <UseInAd orgSlug={orgSlug} brief={playDraft(play)} />}
        <Button type="button" variant="ghost" size="sm" disabled={set.isPending} onClick={() => set.mutate()}>
          {open ? "Turn off" : "Try it again"}
        </Button>
      </div>
    </li>
  );
}

/**
 * What the market research says to try next, and how the tried ones did (marketflow-api
 * marketingos/plays.go). The team's daily ideas and scripts follow the open ones.
 */
export function PlaysPanel({ plays, orgSlug }: { plays: Play[]; orgSlug: string }) {
  const open = plays.filter(isOpen);
  const closed = plays.filter((p) => !isOpen(p));
  return (
    <GlassPanel
      title="What to try next"
      description="What works for others, turned into something for your business. Your team uses these in new ideas and scripts, and your own results decide which stay."
    >
      {open.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing to try yet. This list fills itself once your competitors&apos; ads have been read.</p>
      ) : (
        <ul className="divide-y divide-border">
          {open.map((p) => (
            <PlayRow key={p.id} play={p} orgSlug={orgSlug} />
          ))}
        </ul>
      )}
      {closed.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground">Did not work or turned off ({closed.length})</summary>
          <ul className="divide-y divide-border">
            {closed.map((p) => (
              <PlayRow key={p.id} play={p} orgSlug={orgSlug} />
            ))}
          </ul>
        </details>
      )}
    </GlassPanel>
  );
}
