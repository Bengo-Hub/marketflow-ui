import { apiClient } from "./client";
import type { RemedyLink } from "./ads";

/**
 * Ads account setup assistant (item 65): a checklist per connected ad account. MarketFlow makes the
 * free fixes by itself; every other fix runs only after the owner has seen its changes and
 * confirmed. Contract: marketflow-api internal/modules/adsetup.
 */

export type SetupStatus = "ok" | "action" | "warning" | "info" | "unknown";

export interface SetupAccount {
  connected_account_id: string;
  platform: "google" | "meta" | "tiktok" | string;
  external_id: string;
  name: string;
  status: string;
}

export interface SetupField {
  key: string;
  label: string;
  value: string;
  max?: number;
  required?: boolean;
  /** A picture the owner may tick (value "yes"), shown cut to the shape that is sent. */
  picture?: { url: string; source: string; ratio: number };
}

export interface SetupFix {
  label: string;
  changes: string[];
  fields?: SetupField[];
  token: string;
}

/**
 * What MarketFlow does with a check by itself: made it, is making it, was refused and tries again,
 * left it to me, waits for something only I have, or does it in the daily check.
 */
export interface SetupAuto {
  state: "done" | "applying" | "retry" | "manual" | "needs" | "daily";
  text: string;
  at?: string;
  next?: string;
  link?: { label: string; url: string };
}

export interface SetupItem {
  key: string;
  title: string;
  status: SetupStatus;
  detail: string;
  points?: string[];
  /** What the owner does themselves, in order. */
  steps?: string[];
  /** The platform's own words, for support. */
  support?: string;
  link?: { label: string; url: string };
  /** The pages of the steps, each a button under its step; link is then the first of them. */
  links?: RemedyLink[];
  fix?: SetupFix;
  auto?: SetupAuto;
  /** No platform lets MarketFlow read this point, so I tick it as done myself. */
  confirm?: boolean;
  /** When I ticked it. */
  confirmed_at?: string;
}

export interface SetupChecklist {
  account: SetupAccount;
  items: SetupItem[];
  checked_at: string;
  can_fix: boolean;
  /** MarketFlow is making a fix now, so the page asks again shortly. */
  applying?: boolean;
}

const base = "/api/v1/ads-setup";

export const adsSetupApi = {
  accounts: () => apiClient.get<{ data: SetupAccount[] }>(base).then((r) => r.data.data ?? []),
  checklist: (id: string, refresh = false) =>
    apiClient.get<SetupChecklist>(`${base}/${id}`, { params: refresh ? { refresh: 1 } : undefined }).then((r) => r.data),
  fix: (id: string, item: string, token: string, input: Record<string, string>) =>
    apiClient.post<SetupChecklist>(`${base}/${id}/fix`, { item, token, input }).then((r) => r.data),
  /** Ticks a point no platform lets MarketFlow read as done, or takes the tick back. */
  confirm: (id: string, item: string, done: boolean) => apiClient.post<SetupChecklist>(`${base}/${id}/confirm`, { item, done }).then((r) => r.data),
};

/** Whether MarketFlow is on this check by itself, so nothing is asked of me. */
export const isMarketFlowsTurn = (i: SetupItem) => i.status !== "ok" && ["applying", "retry", "daily"].includes(i.auto?.state ?? "");

/** The page's sections, each in the API's own order. "Done" also counts nothing-to-do notes. */
export function groupItems(items: SetupItem[]): { key: string; title: string; items: SetupItem[] }[] {
  const of = (s: SetupStatus) => items.filter((i) => i.status === s && !isMarketFlowsTurn(i));
  return [
    { key: "auto", title: "MarketFlow is on it", items: items.filter(isMarketFlowsTurn) },
    { key: "action", title: "Fix now", items: of("action") },
    { key: "warning", title: "Improve", items: of("warning") },
    { key: "unknown", title: "Check yourself", items: of("unknown") },
    { key: "info", title: "Good to know", items: of("info") },
    { key: "ok", title: "Done", items: of("ok") },
  ].filter((g) => g.items.length > 0);
}

/** "2 things to fix, 1 to improve" or "Everything is set up". */
export function summary(items: SetupItem[]): string {
  const n = (s: SetupStatus) => items.filter((i) => i.status === s && !isMarketFlowsTurn(i)).length;
  const auto = items.filter(isMarketFlowsTurn).length;
  const parts: string[] = [];
  if (auto) parts.push(`${auto} being done by MarketFlow`);
  if (n("action")) parts.push(`${n("action")} to fix`);
  if (n("warning")) parts.push(`${n("warning")} to improve`);
  if (n("unknown")) parts.push(`${n("unknown")} to check yourself`);
  return parts.length ? parts.join(", ") : "Everything is set up";
}
