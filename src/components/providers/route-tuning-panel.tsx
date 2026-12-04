"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useRouteTuning, useSaveRouteTuning } from "@/hooks/use-media-routes";
import { apiErrorMessage } from "@/lib/api/errors";
import { ROUTE_FALLBACK_PREFIX, ROUTE_TIMEOUT_PREFIX, type RouteTuning } from "@/lib/api/media-routes";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, RotateCcw } from "lucide-react";

/** The cap in force for display: the saved seconds, else the default. */
export function effectiveTimeout(t: RouteTuning): number {
  const n = Number(t.timeout_s);
  return t.timeout_s && Number.isFinite(n) ? n : t.default_timeout_s;
}

/** The fallback flag in force: the saved value, else the default. */
export function effectiveFallback(t: RouteTuning): boolean {
  return t.fallback ? t.fallback === "true" : t.default_fallback;
}

/** "" when seconds is a whole number from 10 to 900, else why not. */
export function timeoutProblem(v: string): string {
  const n = Number(v);
  if (!/^\d+$/.test(v.trim()) || n < 10 || n > 900) return "Enter whole seconds from 10 to 900.";
  return "";
}

/**
 * Time limits and fallback order per media route (fal card). The ai never waits less than twice
 * what the current model really takes, and a model change clears these values, so a newer model
 * starts from the defaults.
 */
export function RouteTuningPanel({ idPrefix }: { idPrefix: string }) {
  const q = useRouteTuning();
  const save = useSaveRouteTuning();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ route: string; kind: "ok" | "err"; text: string } | null>(null);

  if (q.isLoading) return <p className="mt-4 text-xs text-muted-foreground">Loading the time limits…</p>;
  if (q.isError) return <p className="mt-4 text-xs text-destructive">The time limits could not be loaded. Reload the page to try again.</p>;
  const rows = q.data ?? [];
  if (rows.length === 0) return null;

  const run = (route: string, settings: Record<string, string>, done: string) =>
    save.mutate(settings, {
      onSuccess: () => {
        setDrafts((d) => {
          const next = { ...d };
          delete next[route];
          return next;
        });
        setFeedback({ route, kind: "ok", text: done });
      },
      onError: (e) => setFeedback({ route, kind: "err", text: apiErrorMessage(e, "Save failed. Try again.") }),
    });

  return (
    <section aria-labelledby={`${idPrefix}-tuning`} className="mt-4 rounded-xl border border-border/70 bg-background/40 p-3">
      <h4 id={`${idPrefix}-tuning`} className="text-sm font-semibold text-foreground">
        Time limits and fallback order
      </h4>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
        How long one attempt on each route may run, and whether it waits behind the other routes. MarketFlow never waits less than twice what the current
        model really takes, and changing a tier&apos;s model (here or by Sync models) clears these values so the new model starts from the defaults.
      </p>
      <ul className="mt-3 grid grid-cols-1 gap-3 @3xl:grid-cols-2">
        {rows.map((t) => {
          const id = `${idPrefix}-tune-${t.route.replace(/[^a-z0-9]+/gi, "-")}`;
          const draft = drafts[t.route] ?? String(effectiveTimeout(t));
          const problem = timeoutProblem(draft);
          const fb = effectiveFallback(t);
          const changed = draft !== String(effectiveTimeout(t));
          const custom = Boolean(t.timeout_s || t.fallback);
          return (
            <li key={t.route} className="min-w-0 rounded-lg border border-border/60 p-3">
              <p className="text-sm font-medium text-foreground">{t.label}</p>
              <p className="truncate text-xs text-muted-foreground" title={t.route}>
                {t.route}
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <div className="min-w-0">
                  <label htmlFor={`${id}-secs`} className="text-xs text-muted-foreground">
                    Seconds per attempt (default {t.default_timeout_s})
                  </label>
                  <Input id={`${id}-secs`} inputMode="numeric" className="mt-1 w-28" value={draft} aria-invalid={Boolean(problem)}
                    aria-describedby={problem ? `${id}-err` : undefined}
                    onChange={(e) => {
                      setDrafts((d) => ({ ...d, [t.route]: e.target.value }));
                      setFeedback(null);
                    }} />
                </div>
                <Button type="button" size="sm" disabled={!changed || Boolean(problem) || save.isPending}
                  onClick={() => run(t.route, { [ROUTE_TIMEOUT_PREFIX + t.route]: draft.trim() }, `Saved: ${draft.trim()} s. It applies within about five minutes.`)}>
                  Save
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={!custom || save.isPending}
                  onClick={() => run(t.route, { [ROUTE_TIMEOUT_PREFIX + t.route]: "", [ROUTE_FALLBACK_PREFIX + t.route]: "" }, "Back to the defaults.")}>
                  <RotateCcw aria-hidden /> Defaults
                </Button>
              </div>
              {problem && (
                <p id={`${id}-err`} className="mt-1 text-xs text-destructive">
                  {problem}
                </p>
              )}
              <div className="mt-2 flex items-center justify-between gap-3">
                <label htmlFor={`${id}-fb`} className="text-xs text-foreground">
                  Fallback only (tried after the other routes)
                </label>
                <Switch id={`${id}-fb`} checked={fb} disabled={save.isPending} aria-label={`${t.label}: fallback only`}
                  onCheckedChange={(v: boolean) => run(t.route, { [ROUTE_FALLBACK_PREFIX + t.route]: v ? "true" : "false" }, v ? "Now a fallback." : "Now tried in its normal place.")} />
              </div>
              <div role="status" aria-live="polite">
                {feedback?.route === t.route && (
                  <p className={cn("mt-2 flex items-start gap-1.5 text-xs", feedback.kind === "ok" ? "text-success" : "text-destructive")}>
                    {feedback.kind === "ok" ? <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> : <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />}
                    <span className="break-words">{feedback.text}</span>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
