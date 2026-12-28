"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { BuyCreditsBadge, useAiCreditsOut } from "@/components/billing/buy-credits-badge";
import { useMotion } from "@/hooks/use-creative";
import { creativeApi, type CreativeVersion, type Tier } from "@/lib/api/creative";

const LENGTHS = ["4", "5", "8", "10"];

/**
 * "Make it move" (owner 2026-12-28): the movement is written for the user from the poster itself,
 * the brand context and what the poster advertises, and can be edited before the clip is made.
 * What the user types or picks always wins over a suggestion that arrives later.
 */
export function MotionForm({ briefId, version: v, onDone }: { briefId: string; version: CreativeVersion; onDone: () => void }) {
  const motion = useMotion(briefId);
  const idea = useQuery({ queryKey: ["motion-idea", v.id], queryFn: () => creativeApi.motionIdea(v.id), staleTime: Infinity, retry: false });
  const [typed, setTyped] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [tier, setTier] = useState<Tier>("standard");
  const credits = useAiCreditsOut();
  const prompt = typed ?? idea.data?.prompt ?? "";
  const offered = String(idea.data?.seconds ?? 5);
  const seconds = picked ?? (LENGTHS.includes(offered) ? offered : "5");
  const hint = idea.isLoading
    ? "Reading your poster to suggest a movement. You can also type your own."
    : idea.data
      ? "Written for this poster. Change anything you like."
      : "Optional. For example: slow push in, steam rising from the cup.";
  return (
    <>
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">A short clip of version {v.version_no} for Reels, Stories, Status and ads. It takes a few minutes and uses AI credits.</p>
        {credits.out && <BuyCreditsBadge />}
        <Field label="Movement" htmlFor="mo-p" hint={hint}>
          <Textarea
            id="mo-p"
            rows={4}
            value={prompt}
            maxLength={1000}
            aria-busy={idea.isLoading}
            placeholder={idea.isLoading ? "Reading your poster..." : undefined}
            onChange={(e) => setTyped(e.target.value)}
          />
        </Field>
        {idea.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground" role="status">
            <span>The poster could not be read just now.</span>
            <Button size="sm" variant="outline" disabled={idea.isFetching} onClick={() => void idea.refetch()}>
              <PenLine /> {idea.isFetching ? "Reading..." : "Suggest a movement"}
            </Button>
          </div>
        )}
        {idea.data?.keeps_words && <p className="text-xs text-muted-foreground">The words, logo and products on your poster stay as printed; the rest of the picture moves.</p>}
        <Field label="Length" hint={idea.data?.keeps_words ? "Google Performance Max ads need at least 10 seconds." : undefined}>
          <CapsuleTabs label="Length in seconds" value={seconds} onChange={setPicked} options={LENGTHS.map((s) => ({ value: s, label: `${s} s` }))} />
        </Field>
        <Field label="Quality">
          <CapsuleTabs label="Quality" value={tier} onChange={setTier} options={[{ value: "standard", label: "Standard" }, { value: "premium", label: "Premium" }]} />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button
          disabled={motion.isPending || credits.out}
          onClick={() => motion.mutate({ id: v.id, data: { prompt: prompt.trim() || undefined, seconds: Number(seconds), tier } }, { onSuccess: onDone })}
        >
          {motion.isPending ? "Starting..." : "Make motion poster"}
        </Button>
      </DialogFooter>
    </>
  );
}
