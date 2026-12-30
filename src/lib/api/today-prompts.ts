import { apiClient } from "./client";
import type { StoryCast } from "./studio-extras";

/** The whole Story series form a story idea fills in (marketflow-api todayprompts.StoryIdea). */
export interface StoryIdea {
  premise: string;
  genre: string;
  cast: StoryCast[];
  episodes: number;
  beats?: string[];
  cta?: string;
}

/**
 * One "Made for you today" idea: the pill shows the title, a tap fills the box with the prompt.
 * A story idea (plan feature marketflow_story_ideas) fills the whole Story series form instead.
 */
export interface TodayPrompt {
  title: string;
  format: "video" | "poster" | "story";
  offering: string;
  angle?: string;
  audience?: string;
  why_today?: string;
  prompt: string;
  /** The research play the idea follows; it goes with the brief so its results count for the play. */
  play?: string;
  story?: StoryIdea;
}

/** The business's ideas for its date (marketflow-api GET /tenant/today-prompts). */
export interface TodayPrompts {
  enabled: boolean;
  date: string;
  /** generated, shared (the Forever set) or seed (written ahead while today's set is made). */
  source: "generated" | "shared" | "seed" | "";
  generating: boolean;
  items: TodayPrompt[];
}

export const todayPromptsApi = {
  get: () => apiClient.get<TodayPrompts>("/api/v1/tenant/today-prompts").then((r) => r.data),
};
