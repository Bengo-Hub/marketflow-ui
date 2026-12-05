"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { STORY_GENRES, type StoryCast, type StoryGenre, type StorySeriesInput } from "@/lib/api/studio-extras";
import type { StoryIdea } from "@/lib/api/today-prompts";

/** Plan features (subscriptions-api catalogue, 2026-12-05): both Growth and up. */
export const FEATURE_STORY_SERIES = "marketflow_story_series";
export const FEATURE_STORY_IDEAS = "marketflow_story_ideas";

export const STORY_MIN_EPISODES = 3;
export const STORY_MAX_EPISODES = 8;
export const STORY_MAX_CAST = 4;
const MAX_PREMISE = 600;
const MAX_LINE = 300;

/** One character as the form holds it. */
export interface CastDraft {
  name: string;
  role: string;
  look: string;
  voice: "female" | "male";
}

/** The Story series choices (owner, 2026-12-05): the bible, the cast, how many episodes and when. */
export interface StoryDraft {
  premise: string;
  genre: StoryGenre;
  cast: CastDraft[];
  episodes: number;
  start: string; // datetime-local
  intervalDays: number;
  beats: string[]; // "" leaves the episode to the writer
  cta: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
function tomorrowAt6pm(): string {
  const d = new Date(Date.now() + 24 * 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
}

export const emptyCast = (): CastDraft => ({ name: "", role: "", look: "", voice: "female" });

export const emptyStory = (): StoryDraft => ({
  premise: "", genre: "drama", cast: [emptyCast()], episodes: 4, start: tomorrowAt6pm(), intervalDays: 1, beats: [], cta: "",
});

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** A series can be created: what it is about, a premise and every character named. */
export function storyOk(d: StoryDraft): boolean {
  const premise = d.premise.trim();
  return (
    premise.length > 0 &&
    premise.length <= MAX_PREMISE &&
    d.cast.length >= 1 &&
    d.cast.length <= STORY_MAX_CAST &&
    d.cast.every((c) => c.name.trim().length > 0)
  );
}

/** The request body for the series; every choice in the form lands in it. */
export function storyInput(d: StoryDraft, base: Pick<StorySeriesInput, "title" | "offering" | "audiences" | "language">): StorySeriesInput {
  const start = new Date(d.start);
  const episodes = clamp(d.episodes, STORY_MIN_EPISODES, STORY_MAX_EPISODES);
  const beats = d.beats.slice(0, episodes).map((b) => b.trim());
  while (beats.length && !beats[beats.length - 1]) beats.pop();
  const cast: StoryCast[] = d.cast.slice(0, STORY_MAX_CAST).map((c) => ({
    name: c.name.trim(),
    role: c.role.trim(),
    ...(c.look.trim() ? { look: c.look.trim() } : {}),
    voice: c.voice,
  }));
  return {
    ...base,
    episodes,
    interval_days: clamp(d.intervalDays, 1, 14),
    start_at: Number.isNaN(start.getTime()) ? undefined : start.toISOString(),
    bible: { premise: d.premise.trim(), genre: d.genre, cast },
    beats: beats.length ? beats : undefined,
    cta: d.cta.trim() || undefined,
  };
}

/** The form filled from a "Made for you today" story idea; when and how often stay as they were. */
export function storyDraftFromIdea(idea: StoryIdea, current: StoryDraft): StoryDraft {
  const genre = (STORY_GENRES as readonly string[]).includes(idea.genre) ? (idea.genre as StoryGenre) : "drama";
  const cast = (idea.cast ?? []).filter((c) => c.name?.trim()).slice(0, STORY_MAX_CAST).map((c) => ({
    name: c.name.slice(0, 40),
    role: (c.role ?? "").slice(0, 80),
    look: (c.look ?? "").slice(0, 200),
    voice: c.voice === "male" ? ("male" as const) : ("female" as const),
  }));
  const episodes = clamp(Number(idea.episodes) || 4, STORY_MIN_EPISODES, STORY_MAX_EPISODES);
  return {
    ...current,
    premise: (idea.premise ?? "").slice(0, MAX_PREMISE),
    genre,
    cast: cast.length ? cast : [emptyCast()],
    episodes,
    beats: (idea.beats ?? []).slice(0, episodes).map((b) => b.slice(0, MAX_LINE)),
    cta: (idea.cta ?? "").slice(0, MAX_LINE),
  };
}

const GENRE_LABELS: Record<StoryGenre, string> = {
  drama: "Drama", comedy: "Comedy", romance: "Romance", mystery: "Mystery", inspiring: "Inspiring",
};

export function StorySeriesFields({ value, onChange }: { value: StoryDraft; onChange: (v: StoryDraft) => void }) {
  const set = (patch: Partial<StoryDraft>) => onChange({ ...value, ...patch });
  const setCast = (i: number, patch: Partial<CastDraft>) => set({ cast: value.cast.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  return (
    <div className="space-y-4 rounded-xl border border-border p-3">
      <Field label="The story" required htmlFor="ss-premise" hint="One to three sentences: who wants what, what stands in the way, and how your offering turns out to be the answer.">
        <Textarea id="ss-premise" rows={3} maxLength={MAX_PREMISE} value={value.premise}
          placeholder="For example: A shop owner in Kisumu loses sales every time the internet drops, until her till keeps selling offline."
          onChange={(e) => set({ premise: e.target.value })} />
      </Field>
      <Field label="Genre">
        <CapsuleTabs label="Genre" value={value.genre} onChange={(g) => set({ genre: g })}
          options={STORY_GENRES.map((g) => ({ value: g, label: GENRE_LABELS[g] }))} />
      </Field>
      <div className="space-y-2">
        <p className="text-sm font-medium">The characters</p>
        <p className="text-xs text-muted-foreground">The same people appear in every episode. Describe how each one looks so every episode draws the same person.</p>
        {value.cast.map((c, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-border p-2" role="group" aria-label={`Character ${i + 1}`}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Name" required htmlFor={`ss-name-${i}`}>
                <Input id={`ss-name-${i}`} value={c.name} maxLength={40} placeholder="For example: Achieng" onChange={(e) => setCast(i, { name: e.target.value })} />
              </Field>
              <Field label="Role in the story" htmlFor={`ss-role-${i}`}>
                <Input id={`ss-role-${i}`} value={c.role} maxLength={80} placeholder="For example: the shop owner" onChange={(e) => setCast(i, { role: e.target.value })} />
              </Field>
            </div>
            <Field label="Look" htmlFor={`ss-look-${i}`}>
              <Input id={`ss-look-${i}`} value={c.look} maxLength={200} placeholder="For example: woman in her forties, kitenge apron, short braids" onChange={(e) => setCast(i, { look: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CapsuleTabs label={`Voice of character ${i + 1}`} value={c.voice} onChange={(v) => setCast(i, { voice: v })}
                options={[{ value: "female" as const, label: "Female voice" }, { value: "male" as const, label: "Male voice" }]} />
              {value.cast.length > 1 && (
                <Button type="button" size="sm" variant="ghost" aria-label={`Remove character ${i + 1}`}
                  onClick={() => set({ cast: value.cast.filter((_, j) => j !== i) })}>
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
          </div>
        ))}
        {value.cast.length < STORY_MAX_CAST && (
          <Button type="button" size="sm" variant="outline" onClick={() => set({ cast: [...value.cast, emptyCast()] })}>
            <Plus /> Add a character
          </Button>
        )}
      </div>
      <Field label="How many episodes" hint="Each episode ends on a cliffhanger; the last one is the finale.">
        <CapsuleTabs label="How many episodes" value={String(value.episodes)} onChange={(v) => set({ episodes: Number(v) })}
          options={Array.from({ length: STORY_MAX_EPISODES - STORY_MIN_EPISODES + 1 }, (_, i) => {
            const n = i + STORY_MIN_EPISODES;
            return { value: String(n), label: String(n) };
          })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First episode goes out" htmlFor="ss-start">
          <Input id="ss-start" type="datetime-local" value={value.start} onChange={(e) => set({ start: e.target.value })} />
        </Field>
        <Field label="Days between episodes" htmlFor="ss-gap">
          <Input id="ss-gap" type="number" min={1} max={14} value={value.intervalDays}
            onChange={(e) => set({ intervalDays: clamp(Number(e.target.value) || 1, 1, 14) })} />
        </Field>
      </div>
      <Field label="Call to action (finale)" htmlFor="ss-cta" hint="The one next step the finale asks for.">
        <Input id="ss-cta" value={value.cta} maxLength={MAX_LINE} placeholder="For example: Book a demo on WhatsApp" onChange={(e) => set({ cta: e.target.value })} />
      </Field>
      <div className="space-y-2">
        <p className="text-sm font-medium">What happens in each episode</p>
        <p className="text-xs text-muted-foreground">Optional. Leave a line empty and the writer follows the story above.</p>
        {Array.from({ length: value.episodes }, (_, i) => (
          <Field key={`${value.episodes}-${i}`} label={i === value.episodes - 1 ? "The finale" : `Episode ${i + 1}`} htmlFor={`ss-beat-${i}`}>
            <Textarea id={`ss-beat-${i}`} rows={2} maxLength={MAX_LINE} value={value.beats[i] ?? ""}
              onChange={(e) => {
                const beats = [...value.beats];
                while (beats.length < value.episodes) beats.push("");
                beats[i] = e.target.value;
                set({ beats });
              }} />
          </Field>
        ))}
      </div>
    </div>
  );
}
