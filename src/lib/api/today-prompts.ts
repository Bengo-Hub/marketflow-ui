import { apiClient } from "./client";

/** One "Made for you today" idea: the pill shows the title, a tap fills the box with the prompt. */
export interface TodayPrompt {
  title: string;
  format: "video" | "poster";
  offering: string;
  angle?: string;
  audience?: string;
  why_today?: string;
  prompt: string;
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
