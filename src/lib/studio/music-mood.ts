/**
 * The music mood picker on the script (Phase 2, scene-matched sound). The writer sets the
 * script's music mood in its own words ("warm, light acoustic"); the owner can swap it for one of
 * a few plain moods, or keep the writer's. The mood shapes the generated score only, and the music
 * always builds to the end card.
 */
export const MUSIC_MOODS = ["calm", "upbeat", "warm", "tense", "inspiring"] as const;
export type MusicMood = (typeof MUSIC_MOODS)[number];

/** The picker's choice for a script mood: one of the plain moods, else "" (the writer's own). */
export function moodChoice(mood?: string): MusicMood | "" {
  const m = (mood ?? "").trim().toLowerCase();
  return (MUSIC_MOODS as readonly string[]).includes(m) ? (m as MusicMood) : "";
}

/** The mood saved for a choice: the plain mood, or back to the writer's own for "". */
export function moodFor(choice: MusicMood | "", writers?: string): string | undefined {
  if (choice) return choice;
  const w = (writers ?? "").trim();
  return w || undefined;
}
