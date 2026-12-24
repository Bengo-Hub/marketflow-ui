"use client";

import { useState } from "react";
import { Coins, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useVideoBudget } from "@/hooks/use-video-ads";
import type { VideoAdQuote } from "@/lib/api/video-ads";
import { budgetChoice } from "@/lib/studio/video-budget";

const usd = (v: number) => `USD ${v.toFixed(2)}`;

/**
 * Raise one video's budget so every scene stays as planned (owner, 2026-12-24): the business owner
 * sees the extra credits and confirms, for this video only, up to the platform's maximum. A raise
 * in force can go back to the standard limit. Either way the plan is made again and approved again.
 */
export function VideoBudget({
  briefId,
  versionId,
  quote,
  budgetUSD,
  showUSD,
}: {
  briefId: string;
  versionId: string;
  quote: VideoAdQuote;
  /** The budget stored on the version, 0 when none. */
  budgetUSD: number;
  /** Platform staff see provider costs in USD; a business sees its credits. */
  showUSD?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const budget = useVideoBudget(briefId);
  const choice = budgetChoice(quote, budgetUSD);
  if (!choice) return null;

  if (choice.kind === "raised") {
    return (
      <div className="flex flex-col gap-2 rounded-lg border p-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground">
          This video&apos;s budget is raised{showUSD ? ` to ${usd(choice.budgetUSD)}` : ""}, so every scene is made as planned.
        </p>
        <Button variant="ghost" size="sm" disabled={budget.isPending} onClick={() => budget.mutate({ id: versionId, budgetUSD: 0 })}>
          <RotateCcw /> {budget.isPending ? "Changing..." : "Back to the standard limit"}
        </Button>
      </div>
    );
  }

  const price = showUSD ? `about ${usd(choice.budgetUSD)} at provider prices` : `${choice.credits} credits`;
  const extra = showUSD ? "" : choice.extra > 0 ? ` (${choice.extra} more than now)` : "";
  return (
    <div className="space-y-2 rounded-lg border border-warning/40 p-2 text-sm">
      <p>
        Some scenes are shown as pictures to keep this video within its cost limit. Keeping every scene moving costs {price}
        {extra}.
      </p>
      <Button variant="outline" size="sm" onClick={() => setConfirm(true)}>
        <Coins /> Keep every scene moving
      </Button>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Raise this video&apos;s budget?</DialogTitle>
            <DialogDescription>
              {showUSD
                ? `This video may then cost up to ${usd(choice.budgetUSD)} at provider prices instead of the standard limit.`
                : `This video then costs ${choice.credits} credits instead of ${quote.credits_needed}.`}{" "}
              It applies to this video only. The plan is made again, and nothing is charged until you approve it and render.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={budget.isPending}>
              Keep the limit
            </Button>
            <Button
              disabled={budget.isPending}
              onClick={() => budget.mutate({ id: versionId, budgetUSD: choice.budgetUSD }, { onSuccess: () => setConfirm(false) })}
            >
              {budget.isPending ? "Raising..." : showUSD ? `Raise to ${usd(choice.budgetUSD)}` : `Raise, for ${choice.credits} credits`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
