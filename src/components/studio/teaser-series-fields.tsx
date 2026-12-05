"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CapsuleTabs, Field } from "@/components/ui-kit";
import { defaultClues, type TeaserSeriesInput } from "@/lib/api/studio-extras";

/** The Teaser series choices (owner, 2026-11-30): how many ads, when, the reveal's words and each clue. */
export interface TeaserDraft {
  parts: number;
  start: string; // datetime-local
  intervalDays: number;
  launch: string;
  tagline: string;
  cta: string;
  waitlist: string;
  teaser: string;
  clues: string[]; // "" keeps the default line
}

const pad = (n: number) => String(n).padStart(2, "0");
function tomorrowAt6pm(): string {
  const d = new Date(Date.now() + 24 * 3600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
}

export const emptyTeaser = (): TeaserDraft => ({
  parts: 4, start: tomorrowAt6pm(), intervalDays: 2, launch: "", tagline: "", cta: "", waitlist: "", teaser: "Something is coming", clues: [],
});

/** A waitlist link is optional; when given it must be an https link (the series is refused otherwise). */
export const waitlistOk = (link: string) => link.trim() === "" || link.trim().startsWith("https://");

/** The request body for the series. */
export function teaserInput(d: TeaserDraft, base: Pick<TeaserSeriesInput, "title" | "offering" | "audiences" | "language">): TeaserSeriesInput {
  const start = new Date(d.start);
  return {
    ...base,
    parts: d.parts,
    interval_days: d.intervalDays,
    start_at: Number.isNaN(start.getTime()) ? undefined : start.toISOString(),
    launch: d.launch.trim() || undefined,
    tagline: d.tagline.trim() || undefined,
    cta: d.cta.trim() || undefined,
    waitlist_url: d.waitlist.trim() || undefined,
    teaser: d.teaser.trim() || undefined,
    clues: d.clues.slice(0, d.parts).map((c) => c.trim()),
  };
}

export function TeaserSeriesFields({ value, onChange }: { value: TeaserDraft; onChange: (v: TeaserDraft) => void }) {
  const set = (patch: Partial<TeaserDraft>) => onChange({ ...value, ...patch });
  const defaults = defaultClues(value.parts);
  const waitlistBad = !waitlistOk(value.waitlist);
  return (
    <div className="space-y-4 rounded-xl border border-border p-3">
      <Field label="How many ads" hint="The clues come first; the last ad is the reveal.">
        <CapsuleTabs
          label="How many ads"
          value={String(value.parts)}
          onChange={(v) => set({ parts: Number(v) })}
          options={[3, 4, 5].map((n) => ({ value: String(n), label: `${n} ads` }))}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First ad goes out" htmlFor="ts-start">
          <Input id="ts-start" type="datetime-local" value={value.start} onChange={(e) => set({ start: e.target.value })} />
        </Field>
        <Field label="Days between ads" htmlFor="ts-gap">
          <Input id="ts-gap" type="number" min={1} max={14} value={value.intervalDays}
            onChange={(e) => set({ intervalDays: Math.min(14, Math.max(1, Number(e.target.value) || 1)) })} />
        </Field>
      </div>
      <Field label="Clue line on the end card" htmlFor="ts-teaser" hint="Shown in place of the name until the reveal.">
        <Input id="ts-teaser" value={value.teaser} maxLength={80} onChange={(e) => set({ teaser: e.target.value })} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Launch date (reveal)" htmlFor="ts-launch" hint="Optional, as people should read it.">
          <Input id="ts-launch" value={value.launch} maxLength={60} placeholder="For example: 12 December" onChange={(e) => set({ launch: e.target.value })} />
        </Field>
        <Field label="Line under the name (reveal)" htmlFor="ts-tagline">
          <Input id="ts-tagline" value={value.tagline} maxLength={120} placeholder="For example: The gift registry made for Kenya" onChange={(e) => set({ tagline: e.target.value })} />
        </Field>
        <Field label="Next step (reveal)" htmlFor="ts-cta">
          <Input id="ts-cta" value={value.cta} maxLength={120} placeholder="For example: Join the waitlist" onChange={(e) => set({ cta: e.target.value })} />
        </Field>
        <Field label="Waitlist link" htmlFor="ts-wait" hint={waitlistBad ? "Use an https link." : "Optional."}>
          <Input id="ts-wait" value={value.waitlist} maxLength={300} placeholder="https://" onChange={(e) => set({ waitlist: e.target.value })} />
        </Field>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">What each ad shows</p>
        <p className="text-xs text-muted-foreground">The clues never name, show or price the product; each ends with a line that points to the next ad. Leave a line as it is to use the suggestion.</p>
        {defaults.map((d, i) => (
          <Field key={`${value.parts}-${i}`} label={i === value.parts - 1 ? "The reveal" : `Clue ${i + 1}`} htmlFor={`ts-clue-${i}`}>
            <Textarea id={`ts-clue-${i}`} rows={2} maxLength={300} placeholder={d} value={value.clues[i] ?? ""}
              onChange={(e) => {
                const clues = [...value.clues];
                while (clues.length < value.parts) clues.push("");
                clues[i] = e.target.value;
                set({ clues });
              }} />
          </Field>
        ))}
      </div>
    </div>
  );
}
