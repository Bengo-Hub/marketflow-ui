"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, ToneBadge } from "@/components/ui-kit";
import { useClipTrials, useStartClipTrial } from "@/hooks/use-model-compare";
import { useMediaRoutes, useSaveMediaRoute } from "@/hooks/use-media-routes";
import { apiErrorMessage } from "@/lib/api/errors";
import { usd, type ClipRun, type ClipTrial } from "@/lib/api/model-compare";
import type { MediaRoute } from "@/lib/api/media-routes";
import { AlertCircle, Loader2, Play } from "lucide-react";

const MAX_MODELS = 4;
const DEFAULT_MOTION = "Slow push in. The people move naturally and the light stays the same.";
const CLIP_TIERS = ["media.route.video_standard", "media.route.video_premium"];

const startedAt = new Intl.DateTimeFormat("en-KE", { dateStyle: "medium", timeStyle: "short" });

/**
 * Clip models side by side: one picture and one motion made once on each chosen model, with what
 * each clip cost and how long it took, and a button that puts a model into a clip tier.
 */
export function ClipComparePanel({ idPrefix }: { idPrefix: string }) {
  const trialsQ = useClipTrials();
  const routesQ = useMediaRoutes("fal");
  const start = useStartClipTrial();
  const [scene, setScene] = useState<string | null>(null);
  const [motion, setMotion] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  if (trialsQ.isLoading) return <p className="mt-4 text-xs text-muted-foreground">Loading the clip comparisons…</p>;
  if (!trialsQ.data) return <p className="mt-4 text-xs text-destructive">The clip comparisons could not be loaded.</p>;

  const { candidates, trials, max_usd: max, seconds } = trialsQ.data;
  const last = trials[0];
  const sceneURL = scene ?? last?.scene_url ?? "";
  const prompt = motion ?? last?.prompt ?? DEFAULT_MOTION;
  const total = candidates.filter((c) => picked.includes(c.endpoint)).reduce((n, c) => n + c.cost_usd, 0);
  const tooDear = total > max + 1e-9;
  const running = trials.some((t) => t.status === "running");
  const ready = picked.length >= 2 && !tooDear && !running && sceneURL.startsWith("https://") && prompt.trim() !== "";
  const tiers = (routesQ.data ?? []).filter((r) => CLIP_TIERS.includes(r.key));

  return (
    <section aria-labelledby={`${idPrefix}-clips`} className="mt-4 rounded-xl border border-border/70 bg-background/40 p-3">
      <h4 id={`${idPrefix}-clips`} className="text-sm font-semibold text-foreground">
        Compare clip models
      </h4>
      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
        Makes one {seconds} second clip of the same picture on each model you tick. The clips are paid from the fal.ai balance, at most {usd(max)} a comparison.
      </p>

      <div className="mt-3 grid grid-cols-1 gap-3 @3xl:grid-cols-2">
        <Field label="Picture link" htmlFor={`${idPrefix}-scene`} hint="A public https link to a photo or a poster picture without text." hintId={`${idPrefix}-scene-hint`}>
          <Input id={`${idPrefix}-scene`} type="url" value={sceneURL} aria-describedby={`${idPrefix}-scene-hint`} onChange={(e) => setScene(e.target.value)} />
        </Field>
        <Field label="Motion" htmlFor={`${idPrefix}-motion`}>
          <Input id={`${idPrefix}-motion`} value={prompt} maxLength={1000} onChange={(e) => setMotion(e.target.value)} />
        </Field>
      </div>

      <fieldset className="mt-3">
        <legend className="text-xs font-medium text-foreground">Models (two to {MAX_MODELS})</legend>
        <div className="mt-1 grid grid-cols-1 gap-1 @2xl:grid-cols-2">
          {candidates.map((c) => {
            const on = picked.includes(c.endpoint);
            return (
              <label key={c.endpoint} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs hover:bg-muted/60">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={on}
                  disabled={!on && picked.length >= MAX_MODELS}
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== c.endpoint) : [...p, c.endpoint]))}
                />
                <span className="min-w-0 flex-1 break-all font-mono text-foreground">{c.endpoint}</span>
                <span className="shrink-0 tabular text-muted-foreground">{usd(c.cost_usd)} a clip</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="button" size="sm" disabled={!ready || start.isPending}
          onClick={() => start.mutate({ scene_url: sceneURL.trim(), prompt: prompt.trim(), endpoints: picked }, { onSuccess: () => setPicked([]) })}>
          <Play aria-hidden /> {picked.length >= 2 ? `Compare for ${usd(total)}` : "Compare"}
        </Button>
        <p role="status" className="text-xs text-muted-foreground">
          {running ? "A comparison is being made; it takes a few minutes." : tooDear ? `Over the ${usd(max)} limit: untick a model.` : ""}
        </p>
      </div>
      {start.isError && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs text-destructive">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> {apiErrorMessage(start.error, "The comparison could not be started")}
        </p>
      )}

      {trials.length > 0 && (
        <div className="mt-4 space-y-3">
          <TrialResult trial={trials[0]} tiers={tiers} />
          {trials.length > 1 && (
            <details>
              <summary className="min-h-9 cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
                Earlier comparisons ({trials.length - 1})
              </summary>
              <div className="mt-2 space-y-3">
                {trials.slice(1).map((t) => (
                  <TrialResult key={t.id} trial={t} tiers={tiers} />
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function TrialResult({ trial, tiers }: { trial: ClipTrial; tiers: MediaRoute[] }) {
  return (
    <article aria-label={`Comparison of ${startedAt.format(new Date(trial.started_at))}`} className="rounded-lg border border-border/60 p-3">
      <p className="text-xs text-muted-foreground">
        {startedAt.format(new Date(trial.started_at))}, {usd(trial.cost_usd)} {trial.status === "running" ? "expected" : "spent"}. Motion: {trial.prompt}
      </p>
      <div className="mt-2 grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
        {trial.runs.map((r) => (
          <RunResult key={r.endpoint} run={r} tiers={tiers} />
        ))}
      </div>
    </article>
  );
}

function RunResult({ run, tiers }: { run: ClipRun; tiers: MediaRoute[] }) {
  const save = useSaveMediaRoute("fal");
  return (
    <div className="min-w-0 rounded-lg bg-muted/40 p-2">
      {run.status === "done" && run.url ? (
        <video src={run.url} controls loop muted playsInline preload="metadata" aria-label={`Clip made by ${run.endpoint}`}
          className="aspect-square w-full rounded-md bg-black object-contain" />
      ) : (
        <div className="grid aspect-square w-full place-items-center rounded-md bg-muted p-3 text-center text-xs text-muted-foreground">
          {run.status === "running" ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-label="Being made" /> : (run.error ?? "Not made")}
        </div>
      )}
      <p className="mt-2 break-all font-mono text-xs text-foreground">{run.endpoint}</p>
      <p className="text-xs tabular text-muted-foreground">
        {usd(run.cost_usd)}
        {run.took_seconds ? `, made in ${Math.round(run.took_seconds)} seconds` : ""}
      </p>
      {run.status === "done" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tiers.map((t) =>
            t.effective === run.endpoint ? (
              <ToneBadge key={t.key} tone="success">
                Runs {t.label.toLowerCase()}
              </ToneBadge>
            ) : (
              <Button key={t.key} type="button" size="xs" variant="outline" disabled={save.isPending}
                onClick={() => save.mutate({ key: t.key, value: run.endpoint, done: "" })}>
                Use for {t.label.toLowerCase()}
              </Button>
            ),
          )}
        </div>
      )}
      {save.isError && <p role="alert" className="mt-1 text-xs text-destructive">{apiErrorMessage(save.error, "The switch was not saved")}</p>}
    </div>
  );
}
