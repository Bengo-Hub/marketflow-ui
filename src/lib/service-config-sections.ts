import type { LucideIcon } from "lucide-react";
import {
  BadgeDollarSign,
  Clapperboard,
  Database,
  FileClock,
  Film,
  Gauge,
  Handshake,
  KeyRound,
  Megaphone,
  MessageSquareReply,
  Network,
  Search,
  Send,
  Settings2,
  BookOpenText,
} from "lucide-react";
import type { ServiceConfig } from "@/lib/api/admin";
import { valueKind, type ValueKind } from "@/lib/service-config-values";

/**
 * The sections of the service config page. A key lands in the section whose prefix is the longest
 * match; anything unmatched lands in "Other". Secrets always land in "Secrets", whatever their key.
 * Add a prefix here when marketflow-api starts reading a new family of keys.
 */
export interface ConfigSection {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  prefixes: string[];
  /** Written by the service itself (scan results, seed markers). Collapsed until opened or searched. */
  system?: boolean;
}

export const SECRETS_SECTION_ID = "secrets";
export const OTHER_SECTION_ID = "other";

export const CONFIG_SECTIONS: ConfigSection[] = [
  {
    id: "ad-budgets",
    title: "Ad budgets and floors",
    description: "The smallest daily budget each ad platform accepts and the floors new campaigns start from.",
    icon: BadgeDollarSign,
    prefixes: ["ads.min_daily_budget.", "ads.min_daily_floor."],
  },
  {
    id: "run-ads",
    title: "Run ads",
    description: "Defaults for the Run ads flow: platforms, days, currency, caps and how campaigns start.",
    icon: Megaphone,
    prefixes: ["run_ads."],
  },
  {
    id: "ads-setup",
    title: "Ads setup and optimiser",
    description: "Conversion actions, audience minimums, the daily optimiser and Google Ads uploads.",
    icon: Gauge,
    prefixes: ["ads_setup.", "ads.", "google_ads."],
  },
  {
    id: "lead-response",
    title: "Lead response",
    description: "Business hours, reminders, follow ups and the daily list for new leads.",
    icon: MessageSquareReply,
    prefixes: ["lead_response."],
  },
  {
    id: "publishing",
    title: "Publishing",
    description: "When posts go out, posting cadence and the links added to posts.",
    icon: Send,
    prefixes: ["publishing.", "posting."],
  },
  {
    id: "presence",
    title: "Presence",
    description: "The daily check of every connected profile: its call budget and automatic updates.",
    icon: Send,
    prefixes: ["presence."],
  },
  {
    id: "creative",
    title: "Creative Studio",
    description: "Posters and video ads: logo, contacts, branding, scenes and how long drafts are kept.",
    icon: Clapperboard,
    prefixes: ["creative."],
  },
  {
    id: "media",
    title: "Media routes and storage",
    description: "Which model renders each kind of media and how long files are kept after use.",
    icon: Film,
    prefixes: ["media."],
  },
  {
    id: "research",
    title: "Research",
    description: "The market research feed and what it adds to the facts and answers.",
    icon: Search,
    prefixes: ["research."],
  },
  {
    id: "deals",
    title: "Deals",
    description: "Deals from qualified leads and price options from the catalogue.",
    icon: Handshake,
    prefixes: ["deals."],
  },
  {
    id: "funnels",
    title: "Lead pages",
    description: "How long archived lead pages are kept.",
    icon: FileClock,
    prefixes: ["funnels."],
  },
  {
    id: SECRETS_SECTION_ID,
    title: "Secrets",
    description: "Values kept hidden until revealed. The encryption key itself is rotated on the Security page.",
    icon: KeyRound,
    prefixes: ["encryption_key"],
  },
  {
    id: "learning",
    title: "Learned phrases",
    description: "Intent phrases the assistant learned from conversations. Written by the service.",
    icon: BookOpenText,
    prefixes: ["learned."],
    system: true,
  },
  {
    id: "endpoint-discovery",
    title: "Endpoint discovery and scans",
    description: "Routes found on other services and the result of each scan. Written by the service.",
    icon: Network,
    prefixes: ["endpoint_discovery.", "endpoint_scan_status."],
    system: true,
  },
  {
    id: "seed",
    title: "Seed markers",
    description: "Markers that record which templates were seeded, so a seed runs once. Written by the service.",
    icon: Database,
    prefixes: ["seed."],
    system: true,
  },
];

export const OTHER_SECTION: ConfigSection = {
  id: OTHER_SECTION_ID,
  title: "Other",
  description: "Settings that do not belong to a named section yet.",
  icon: Settings2,
  prefixes: [],
};

/** A setting the UI knows by name, with a label, help text, its built-in fallback and a check. */
export interface KnownSetting {
  key: string;
  label: string;
  hint: string;
  fallback: string;
  validate?: (v: string) => string | null;
  multiline?: boolean;
}

/** Where the shown value comes from. "builtin" is a known setting with no stored row. */
export type ValueSource = "platform" | "override" | "builtin";

export interface ConfigItem {
  key: string;
  label: string;
  description: string;
  value: string;
  kind: ValueKind;
  source: ValueSource;
  secret: boolean;
  configType: string;
  known?: KnownSetting;
  row?: ServiceConfig;
}

export interface ConfigGroup {
  section: ConfigSection;
  items: ConfigItem[];
  overrides: number;
}

/** The section a key belongs to: secrets first, then the longest matching prefix, else Other. */
export function sectionFor(key: string, isSecret = false): ConfigSection {
  if (isSecret) return CONFIG_SECTIONS.find((s) => s.id === SECRETS_SECTION_ID)!;
  let best: ConfigSection | null = null;
  let bestLen = -1;
  for (const s of CONFIG_SECTIONS) {
    for (const p of s.prefixes) {
      if ((key === p || key.startsWith(p)) && p.length > bestLen) {
        best = s;
        bestLen = p.length;
      }
    }
  }
  return best ?? OTHER_SECTION;
}

const WORDS: Record<string, string> = {
  kes: "KES",
  usd: "USD",
  url: "URL",
  urls: "URLs",
  api: "API",
  cta: "CTA",
  ai: "AI",
  kb: "KB",
  flp: "FLP",
  ttl: "TTL",
  id: "ID",
  ids: "IDs",
  tiktok: "TikTok",
  google: "Google",
  meta: "Meta",
  whatsapp: "WhatsApp",
  sms: "SMS",
  cbd: "CBD",
  ui: "UI",
};

function words(segment: string): string {
  return segment
    .split(/[_\-\s]+/)
    .filter(Boolean)
    .map((w) => WORDS[w.toLowerCase()] ?? w.toLowerCase())
    .join(" ");
}

function sentence(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/**
 * A readable name from a raw key. The family name ("run_ads.") is dropped since the section says
 * it, and a trailing qualifier reads in brackets: ads.min_daily_budget.google is
 * "Min daily budget (Google)", run_ads.rule_of_thumb_kes is "Rule of thumb KES".
 */
export function labelFromKey(key: string): string {
  const parts = key.split(".").filter(Boolean);
  const rest = parts.length > 1 ? parts.slice(1) : parts;
  if (rest.length === 1) return sentence(words(rest[0]));
  const head = rest.slice(0, -1).map(words).join(" ");
  return `${sentence(head)} (${sentence(words(rest[rest.length - 1]))})`;
}

/**
 * Stored rows plus the known settings that have no row yet, grouped into sections in page order.
 * The tenant list mixes platform rows (is_override false) with the tenant's own overrides.
 */
export function groupSettings(rows: ServiceConfig[], known: KnownSetting[] = []): ConfigGroup[] {
  const byKey = new Map<string, ConfigItem>();
  const knownByKey = new Map(known.map((k) => [k.key, k]));
  for (const r of rows) {
    const k = knownByKey.get(r.config_key);
    byKey.set(r.config_key, {
      key: r.config_key,
      label: k?.label ?? labelFromKey(r.config_key),
      description: k?.hint ?? r.description ?? "",
      value: r.config_value,
      kind: valueKind(r.config_value, { key: r.config_key, type: r.config_type, secret: r.is_secret }),
      source: r.is_override ? "override" : "platform",
      secret: r.is_secret,
      configType: r.config_type,
      known: k,
      row: r,
    });
  }
  for (const k of known) {
    if (byKey.has(k.key)) continue;
    byKey.set(k.key, {
      key: k.key,
      label: k.label,
      description: k.hint,
      value: k.fallback,
      kind: valueKind(k.fallback, { key: k.key }),
      source: "builtin",
      secret: false,
      configType: "string",
      known: k,
    });
  }

  const groups = new Map<string, ConfigGroup>();
  for (const item of byKey.values()) {
    const section = sectionFor(item.key, item.secret);
    const g = groups.get(section.id) ?? { section, items: [], overrides: 0 };
    g.items.push(item);
    if (item.source === "override") g.overrides += 1;
    groups.set(section.id, g);
  }
  const order = [...CONFIG_SECTIONS, OTHER_SECTION];
  // Named sections first, then Other, then the collapsed system sections at the foot.
  const rank = (s: ConfigSection) => (s.system ? 1000 : 0) + (s.id === OTHER_SECTION_ID ? 500 : 0) + order.indexOf(s);
  return [...groups.values()]
    .map((g) => ({ ...g, items: g.items.sort((a, b) => a.key.localeCompare(b.key)) }))
    .sort((a, b) => rank(a.section) - rank(b.section));
}

/** True when the search term appears in the key, label, description or a visible value. */
export function matchesSearch(item: ConfigItem, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  const hay = [item.key, item.label, item.description, item.secret ? "" : item.value].join("\n").toLowerCase();
  return t.split(/\s+/).every((w) => hay.includes(w));
}

/** The groups with only the items that pass the search and the overrides filter; empty groups drop out. */
export function filterGroups(groups: ConfigGroup[], term: string, overridesOnly = false): ConfigGroup[] {
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => matchesSearch(i, term) && (!overridesOnly || i.source === "override")),
    }))
    .filter((g) => g.items.length > 0);
}
