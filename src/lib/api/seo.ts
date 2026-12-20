import { apiClient } from "./client";

/**
 * Growth plan Phase 6 (marketflow-api seo module): search terms from Search Console, the Google
 * Business Profile through MarketFlow's own connection (since 2026-12-20), and Google reviews with Vera's
 * reply drafts. Each route answers 403 feature_not_available when the plan lacks it.
 */
export interface SearchTerm {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchTermsSummary {
  updated_at: string;
  start: string;
  end: string;
  property: string;
  terms: SearchTerm[];
}

export type ProfileState = "connected" | "not_connected" | "waiting_google" | "unavailable";

export interface ProfileStatus {
  state: ProfileState;
  message: string;
  location_name?: string;
  review_url?: string;
  /** The MarketFlow connection: disconnected, needs_location, connected or reconnect. */
  connection?: "disconnected" | "needs_location" | "connected" | "reconnect" | "";
  /** Where Connect starts (GET returns Google's consent URL). */
  connect_path?: string;
  /** A location is connected. */
  linked: boolean;
  account_id?: string;
}

export interface SearchInsights {
  search_console: {
    connected: boolean;
    properties: { id: string; property: string; label: string; status: string }[];
    connect_path: string;
    summary: SearchTermsSummary | null;
  };
  business_profile: ProfileStatus;
  features: Record<"gbp_posts" | "review_autoreply" | "profile_autosync" | "search_terms_ads", boolean>;
}

export interface ProfilePerformance {
  from: string;
  to: string;
  totals: Record<string, number>;
  keywords: { keyword: string; value: number; below_threshold: boolean }[];
  state: ProfileState;
  message?: string;
}

export type ReplyStatus = "none" | "draft" | "sent" | "on_google" | "failed";

export interface Review {
  id: string;
  stars: number;
  text: string;
  author_name: string;
  contact_id?: string;
  created_at: string;
  follow_up_task_id?: string;
  reply: { status: ReplyStatus; draft?: string; text?: string; sent_at?: string; sent_by?: string; error?: string };
}

export interface ThemeSuggestion extends SearchTerm {
  phrase: string;
}

export const seoApi = {
  insights: async () => (await apiClient.get<SearchInsights>("/api/v1/seo/insights")).data,
  connectSearchConsole: async (path: string) => (await apiClient.get<{ url: string }>(path, { withCredentials: true })).data.url,
  linkProfile: async () => (await apiClient.post<ProfileStatus>("/api/v1/seo/business-profile/link")).data,
  unlinkProfile: async () => {
    await apiClient.delete("/api/v1/seo/business-profile/link");
  },
  performance: async () => (await apiClient.get<ProfilePerformance>("/api/v1/seo/business-profile/performance")).data,
  reviews: async () =>
    (await apiClient.get<{ data: Review[]; auto_reply: boolean; can_reply: boolean }>("/api/v1/seo/reviews")).data,
  saveDraft: async (id: string, text: string) => (await apiClient.put<Review>(`/api/v1/seo/reviews/${id}/draft`, { text })).data,
  send: async (id: string, text: string) => (await apiClient.post<Review>(`/api/v1/seo/reviews/${id}/send`, { text })).data,
  redraft: async (id: string) => (await apiClient.post<Review>(`/api/v1/seo/reviews/${id}/redraft`)).data,
  setAutoReply: async (on: boolean) => (await apiClient.put<{ auto_reply: boolean }>("/api/v1/seo/reviews/settings", { auto_reply: on })).data,
  /** Null when the plan does not include search terms in ads (403) or the route is not live (404). */
  searchThemes: () =>
    apiClient
      .get<{ themes: ThemeSuggestion[]; item: { key: string; title: string; status: string; detail: string; link?: { label: string; url: string } } }>(
        "/api/v1/seo/search-themes",
      )
      .then((r) => r.data)
      .catch((e: { response?: { status?: number } }) => {
        if (e?.response?.status === 403 || e?.response?.status === 404) return null;
        throw e;
      }),
};

/** Business Profile metric names as a person reads them. */
export const METRIC_LABELS: Record<string, string> = {
  CALL_CLICKS: "Calls",
  BUSINESS_DIRECTION_REQUESTS: "Direction requests",
  WEBSITE_CLICKS: "Website clicks",
  BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: "Seen on Search (computer)",
  BUSINESS_IMPRESSIONS_MOBILE_SEARCH: "Seen on Search (phone)",
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: "Seen on Maps (computer)",
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: "Seen on Maps (phone)",
};

export const pct = (n: number) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;
