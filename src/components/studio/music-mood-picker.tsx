"use client";

import { CapsuleTabs, Field } from "@/components/ui-kit";
import { MUSIC_MOODS, moodChoice, type MusicMood } from "@/lib/studio/music-mood";

const LABEL: Record<MusicMood, string> = { calm: "Calm", upbeat: "Upbeat", warm: "Warm", tense: "Tense", inspiring: "Inspiring" };

/**
 * The music mood of a video ad's script: the writer's own pick or one of a few plain moods. It
 * shapes the generated music only (from the music audio level up); the music always builds to the
 * end card.
 */
export function MusicMoodPicker({ value, writers, onChange }: { value?: string; writers?: string; onChange: (choice: MusicMood | "") => void }) {
  const own = (writers ?? "").trim();
  return (
    <Field label="Music mood" hint={own && !moodChoice(own) ? `The writer chose "${own}".` : "How the background music feels. It builds to the end card."}>
      <CapsuleTabs
        label="Music mood"
        options={[{ value: "" as const, label: "Writer's pick" }, ...MUSIC_MOODS.map((m) => ({ value: m, label: LABEL[m] }))]}
        value={moodChoice(value)}
        onChange={onChange}
      />
    </Field>
  );
}
