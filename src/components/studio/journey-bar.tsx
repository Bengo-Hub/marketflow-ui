"use client";

import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import type { Journey } from "@/lib/studio/journey";

/**
 * The steps from idea to post on a Studio brief (item 38). Finished steps are ticked, the step to
 * do now is highlighted, and one button takes the owner to it. `notice` is the hand-off line
 * ("Opened in the Studio from WhatsApp").
 */
export function JourneyBar({ journey, notice, onGo }: { journey: Journey; notice?: string; onGo: () => void }) {
  const busy = journey.steps.some((s) => s.state === "busy");
  return (
    <GlassPanel>
      {notice && (
        <p role="status" className="mb-3 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
          {notice}
        </p>
      )}
      <ol aria-label="Steps from idea to post" className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
        {journey.steps.map((s, i) => (
          <li key={s.key} className="flex items-center gap-1" aria-current={s.state === "current" || s.state === "busy" ? "step" : undefined}>
            {i > 0 && <span aria-hidden className="mx-1 h-px w-3 bg-border" />}
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1",
                s.state === "done" && "text-success",
                (s.state === "current" || s.state === "busy") && "bg-primary text-primary-foreground font-medium",
                s.state === "todo" && "text-muted-foreground",
              )}
            >
              {s.state === "done" ? (
                <Check className="size-3.5" aria-hidden />
              ) : s.state === "busy" ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <span aria-hidden className="text-xs tabular-nums">{i + 1}</span>
              )}
              {s.label}
              {s.state === "done" && <span className="sr-only">(done)</span>}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">Now: </span>
          {journey.next}
        </p>
        {!busy && (
          <Button size="sm" className="shrink-0" onClick={onGo}>
            Show me <ArrowRight />
          </Button>
        )}
      </div>
    </GlassPanel>
  );
}
