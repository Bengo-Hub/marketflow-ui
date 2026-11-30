"use client";

import { Check, Circle, LoaderCircle, MinusCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** One render step as marketflow-ai reports it (J6): voice-over, clips, sound, assembly, check, upload. */
export interface RenderStep {
  key: string;
  label: string;
  status: "pending" | "running" | "done" | "failed" | "skipped";
  done?: number;
  total?: number;
  /** The provider's own message when the step failed. */
  error?: string;
}

/** The steps on a version's metadata (render_steps), or none. */
export function renderSteps(metadata: Record<string, unknown> | undefined): RenderStep[] {
  const raw = metadata?.render_steps;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is RenderStep => !!s && typeof s === "object" && typeof (s as RenderStep).key === "string");
}

/**
 * The render's real steps on the Studio card: each one ticks as the providers finish (their
 * webhooks and the media job push them; the card reads them with the brief it already refreshes),
 * and a failed step shows what the provider said.
 */
export function RenderSteps({ steps }: { steps: RenderStep[] }) {
  const shown = steps.filter((s) => s.status !== "skipped");
  if (shown.length === 0) return null;
  return (
    <ol aria-label="Render steps" className="mb-3 space-y-1.5 text-sm">
      {shown.map((s) => (
        <li key={s.key} className="flex gap-2">
          <StepIcon status={s.status} />
          <span className="min-w-0">
            <span className={cn(s.status === "pending" && "text-muted-foreground", s.status === "failed" && "text-destructive")}>
              {s.label}
              {!!s.total && s.total > 1 && (
                <span className="tabular text-muted-foreground">
                  {" "}
                  ({Math.min(s.done ?? 0, s.total)} of {s.total})
                </span>
              )}
            </span>
            {s.status === "failed" && s.error && <span className="block text-xs text-destructive">{s.error}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function StepIcon({ status }: { status: RenderStep["status"] }) {
  const cls = "mt-0.5 size-4 shrink-0";
  switch (status) {
    case "done":
      return <Check className={cn(cls, "text-primary")} aria-label="Done" />;
    case "running":
      return <LoaderCircle className={cn(cls, "animate-spin text-primary")} aria-label="In progress" />;
    case "failed":
      return <XCircle className={cn(cls, "text-destructive")} aria-label="Failed" />;
    case "skipped":
      return <MinusCircle className={cn(cls, "text-muted-foreground")} aria-label="Not needed" />;
    default:
      return <Circle className={cn(cls, "text-muted-foreground")} aria-label="Waiting" />;
  }
}
