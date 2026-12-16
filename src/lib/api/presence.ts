import { apiClient } from "./client";

/**
 * The presence profile (marketflow-api presence, growth plan Phase 7): one view per business made
 * from its owners. auth-api owns the identity (name, logo, contacts, hours), MarketFlow the brand
 * voice and the approved bios, and the action-link resolver picks the links. Each field names its
 * source. Each connected place says what it should show; platforms whose API allows it can be
 * pushed (then read back to confirm), the others get the exact text to paste.
 */

export type PresenceSource = "auth-api" | "marketflow" | "resolver";

export interface PresenceField {
  value: string;
  source: PresenceSource;
}

export interface PresenceLink {
  url: string;
  kind: "booking" | "product" | "website" | "storefront" | "funnel" | "profile" | "";
  source: PresenceSource;
}

export type BioLength = "short" | "medium" | "long";

export interface BioVersion {
  text: string;
  version: number;
  by?: string;
  at: string;
}

export interface Bio {
  approved?: BioVersion;
  draft?: string;
  history?: BioVersion[];
  limit: number;
}

export type Bios = Record<BioLength, Bio>;

export interface PresenceProfile {
  name: PresenceField;
  logo: PresenceField;
  email: PresenceField;
  phone: PresenceField;
  whatsapp: PresenceField;
  address: PresenceField;
  review_url: PresenceField;
  voice: PresenceField;
  hours: PresenceField;
  categories: string[];
  categories_source: PresenceSource;
  main_link: PresenceLink;
  links: PresenceLink[];
  booking: PresenceLink;
  bios: Bios;
}

export interface PresenceDiff {
  field: string;
  ours: string;
  theirs: string;
}

export interface PresenceRecord {
  platform: string;
  name: string;
  checked_at: string;
  diffs: PresenceDiff[];
  error?: string;
  waiting?: boolean;
  push?: { at: string; by: string; fields: string[]; confirmed: boolean; unconfirmed?: string[]; error?: string };
}

export interface PresenceFieldView {
  key: string;
  label: string;
  ours: string;
  theirs?: string;
  differs: boolean;
  limit?: number;
}

export interface PresencePlace {
  key: string;
  platform: "facebook" | "youtube" | "google_business" | "instagram" | "tiktok";
  name: string;
  check_url?: string;
  edit_url?: string;
  mode: "push" | "guide";
  note: string;
  fields: PresenceFieldView[];
  record?: PresenceRecord;
}

export interface PresenceCapability {
  platform: string;
  label: string;
  mode: "push" | "guide";
  fields: { key: string; label: string; from: string; limit?: number }[];
  note: string;
  doc_url: string;
  checked: string;
}

export interface PresenceView {
  profile: PresenceProfile;
  places: PresencePlace[];
  capabilities: PresenceCapability[];
  can_manage: boolean;
  autosync: boolean;
  autosync_plan: boolean;
}

export type HolidayChoice = "closed" | "usual" | "hours";

export interface GoogleHoliday {
  date: string;
  name: string;
  choice?: HolidayChoice;
}

export interface HolidayInput {
  date: string;
  choice: HolidayChoice;
  open?: string;
  close?: string;
}

/** The Business Profile scored against Google's advice (marketflow-api presence/optimise.go). */
export interface GoogleOptimisation {
  checked_at: string;
  score: number;
  items: { key: string; label: string; points: number; done: boolean; advice?: string }[];
  holidays: GoogleHoliday[];
  google_changed?: boolean;
  pending?: boolean;
  maps_url?: string;
  new_services: string[];
  error?: string;
  last_post_at?: string;
  last_post_error?: string;
}

export interface GoogleView {
  available: boolean;
  result?: GoogleOptimisation;
  weekly_post: boolean;
  weekly_post_plan: boolean;
  can_manage: boolean;
}

const base = "/api/v1/presence";

export const presenceApi = {
  get: () => apiClient.get<PresenceView>(base).then((r) => r.data),
  check: (key: string) => apiClient.post<PresenceRecord>(`${base}/check`, { key }).then((r) => r.data),
  /** Pushes the chosen fields (every difference when none) and reads the place back. */
  push: (key: string, fields?: string[]) => apiClient.post<PresenceRecord>(`${base}/push`, { key, fields }).then((r) => r.data),
  draftBios: (lengths?: BioLength[]) =>
    apiClient.post<{ bios: Bios; warning?: string }>(`${base}/bios/draft`, { lengths }).then((r) => r.data),
  approveBio: (length: BioLength, text: string) =>
    apiClient.put<{ bios: Bios }>(`${base}/bios/${length}`, { text }).then((r) => r.data.bios),
  setAutosync: (on: boolean) =>
    apiClient.put<{ autosync: boolean; autosync_plan: boolean }>(`${base}/autosync`, { on }).then((r) => r.data),
  /** The Business Profile's last score; calls no platform. */
  google: () => apiClient.get<GoogleView>(`${base}/google`).then((r) => r.data),
  /** Scores the profile now and, when asked, adds the missing offers as services. */
  checkGoogle: (addServices: boolean) =>
    apiClient.post<GoogleOptimisation>(`${base}/google/check`, { add_services: addServices }).then((r) => r.data),
  setHoliday: (v: HolidayInput) => apiClient.put<GoogleOptimisation>(`${base}/google/holidays`, v).then((r) => r.data),
  setWeeklyPost: (on: boolean) => apiClient.put<{ weekly_post: boolean }>(`${base}/google/weekly-post`, { on }).then((r) => r.data),
};

/** Words for where a value comes from. */
export function sourceLabel(s: PresenceSource | string): string {
  switch (s) {
    case "auth-api":
      return "From your account";
    case "marketflow":
      return "From MarketFlow";
    case "resolver":
      return "Picked by MarketFlow";
    default:
      return s;
  }
}

/** What a push did, in one line. */
export function pushSummary(r: PresenceRecord | undefined): string | null {
  const p = r?.push;
  if (!p) return null;
  if (p.error) return `The last change did not go through: ${p.error}`;
  if (p.confirmed) return `Changed and confirmed: ${p.fields.join(", ")}.`;
  return `Sent, but ${(p.unconfirmed ?? []).join(", ")} did not change on the platform.`;
}
