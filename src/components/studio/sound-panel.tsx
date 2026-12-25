"use client";

import { useState, type ReactNode } from "react";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { useSaveSound, useVoices } from "@/hooks/use-video-ads";
import type { CreativeVersion } from "@/lib/api/creative";
import { soundChoices, type SoundChoice, type SoundSamples, type TransitionSound, type VideoAdQuote } from "@/lib/api/video-ads";

const SWITCH = [
  { value: "auto" as const, label: "Auto" },
  { value: "off" as const, label: "Off" },
];

const SAMPLES: { key: keyof SoundSamples; label: string }[] = [
  { key: "transition", label: "Whoosh between scenes" },
  { key: "reveal", label: "Chime as the end card comes in" },
  { key: "intro", label: "Opening sting" },
];

/** What the foley switch says it does and costs. */
export function foleyHint(foley: TransitionSound, quote: VideoAdQuote | undefined, showUSD: boolean): string {
  if (foley === "off") return "No sound is made from the moving scenes.";
  const what = "Steps, a door, a till: sound made from what each moving scene shows, under the voice and music.";
  const usd = quote?.plan?.foley_usd ?? 0;
  if (showUSD && usd > 0) return `${what} About USD ${usd.toFixed(2)}, charged after the render for what is made.`;
  const credits = quote?.foley_credits ?? 0;
  if (credits > 0) return `${what} About ${credits} ${credits === 1 ? "credit" : "credits"} of the price, charged after the render for what is made.`;
  return `${what} Charged after the render for what is made.`;
}

/**
 * The script review's Sound panel (owner, 2026-12-24): the transition sounds with the shared
 * sounds to hear, the foley of the moving scenes with its cost, the music mood (children) and the
 * chosen voice's sample. Each switch saves at once and keeps an approved plan; the quote follows.
 */
export function SoundPanel({
  briefId,
  version,
  quote,
  showUSD,
  children,
}: {
  briefId: string;
  version: CreativeVersion;
  quote?: VideoAdQuote;
  showUSD: boolean;
  children?: ReactNode;
}) {
  const save = useSaveSound(briefId);
  const voices = useVoices();
  const stored = soundChoices(version.metadata);
  const [transitionSounds, setTransitionSounds] = useState<TransitionSound>(stored.transitionSounds);
  const [foley, setFoley] = useState<TransitionSound>(stored.foley);
  const samples = voices.data?.sound_samples;
  const voiceId = typeof version.metadata?.voice === "string" ? version.metadata.voice : "";
  const voice = voiceId ? voices.data?.voices.find((v) => v.voice_id === voiceId) : undefined;
  // Foley is for moving scenes only: the switch shows once the plan has one (or it was switched off).
  const clips = !!quote?.plan?.scenes?.some((s) => s.work === "clip");

  const change = (sound: SoundChoice, set: (v: TransitionSound) => void, next: TransitionSound, prev: TransitionSound) => {
    set(next);
    save.mutate({ id: version.id, sound }, { onError: () => set(prev) });
  };

  return (
    <section aria-labelledby={`sound-${version.id}`} className="space-y-3 rounded-xl border p-3">
      <h3 id={`sound-${version.id}`} className="text-sm font-medium">
        Sound
      </h3>
      <Field
        label="Transition sounds"
        hint={transitionSounds === "off" ? "No whoosh between scenes, no chime on the end card and no opening sting." : "A soft whoosh between scenes, a short chime as the end card comes in and a sting under the opening."}
      >
        <CapsuleTabs
          label="Transition sounds"
          options={SWITCH}
          value={transitionSounds}
          onChange={(v) => change({ transition_sounds: v }, setTransitionSounds, v, transitionSounds)}
        />
        {transitionSounds === "auto" && SAMPLES.some((s) => samples?.[s.key]) && (
          <ul className="mt-2 space-y-1.5">
            {SAMPLES.filter((s) => samples?.[s.key]).map((s) => (
              <li key={s.key} className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="min-w-40">{s.label}</span>
                <audio className="h-8 max-w-full" controls preload="none" src={samples?.[s.key]} aria-label={`Hear the ${s.label.toLowerCase()}`} />
              </li>
            ))}
          </ul>
        )}
      </Field>
      {(clips || foley === "off") && (
        <Field label="Sounds from the moving scenes" hint={foleyHint(foley, quote, showUSD)}>
          <CapsuleTabs label="Sounds from the moving scenes" options={SWITCH} value={foley} onChange={(v) => change({ foley: v }, setFoley, v, foley)} />
        </Field>
      )}
      {children}
      {voice?.preview_url && (
        <Field label="Voice" hint={[voice.name, voice.accent].filter(Boolean).join(", ")}>
          <audio className="h-9 w-full" controls preload="none" src={voice.preview_url} aria-label={`Sample of ${voice.name}`} />
        </Field>
      )}
    </section>
  );
}
