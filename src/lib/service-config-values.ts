/**
 * How a service config value reads on screen. Values are stored as text; these helpers guess the
 * type from the stored config_type, the key and the text itself, and format it for display.
 */
export type ValueKind = "secret" | "empty" | "bool" | "number" | "money" | "duration" | "json" | "list" | "url" | "text";

const BOOL_WORDS: Record<string, boolean> = { true: true, false: false, on: true, off: false, yes: true, no: false };
const DURATION_RE = /^(\d+(\.\d+)?(ns|us|µs|ms|s|m|h|d))+$/;
const LIST_RE = /^[^,\s]+(,[^,\s]+)+$/;
const NUMBER_RE = /^-?\d+(\.\d+)?$/;

/** The currency a key names, from a _kes or _usd part, else null. */
export function currencyFromKey(key: string): string | null {
  const m = /(?:^|[._])(kes|usd)(?:$|[._])/i.exec(key);
  return m ? m[1].toUpperCase() : null;
}

export function parseBool(v: string): boolean | null {
  const b = BOOL_WORDS[v.trim().toLowerCase()];
  return b === undefined ? null : b;
}

/** The parsed JSON when the text is an object or a list, else undefined. */
export function parseJson(v: string): unknown {
  const s = v.trim();
  if (!s.startsWith("{") && !s.startsWith("[")) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

export function valueKind(value: string, opts: { key?: string; type?: string; secret?: boolean } = {}): ValueKind {
  if (opts.secret) return "secret";
  const v = (value ?? "").trim();
  if (!v) return "empty";
  if (parseJson(v) !== undefined || (opts.type ?? "").toLowerCase() === "json") return "json";
  if (parseBool(v) !== null) return "bool";
  if (NUMBER_RE.test(v)) return opts.key && currencyFromKey(opts.key) ? "money" : "number";
  if (DURATION_RE.test(v)) return "duration";
  if (/^https?:\/\/\S+$/i.test(v)) return "url";
  if (LIST_RE.test(v)) return "list";
  return "text";
}

/** 1234.5 reads as "1,234.5"; grouping is fixed so the page and tests agree on every machine. */
export function formatNumber(v: string): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 }).format(n);
}

const UNIT: Record<string, [string, string]> = {
  d: ["day", "days"],
  h: ["hour", "hours"],
  m: ["minute", "minutes"],
  s: ["second", "seconds"],
  ms: ["ms", "ms"],
  us: ["µs", "µs"],
  µs: ["µs", "µs"],
  ns: ["ns", "ns"],
};

/** A Go duration in words: "24h" is "24 hours", "1h30m" is "1 hour 30 minutes", "300ms" is "300 ms". */
export function formatDuration(v: string): string {
  const parts = [...v.trim().matchAll(/(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h|d)/g)];
  if (!parts.length) return v;
  return parts
    .map(([, n, u]) => {
      const [one, many] = UNIT[u];
      return `${n} ${Number(n) === 1 ? one : many}`;
    })
    .join(" ");
}

export function splitList(v: string): string[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A one-line summary of a JSON value: "Object, 4 fields" or "List, 3 items". */
export function summarizeJson(v: string): string {
  const j = parseJson(v);
  if (Array.isArray(j)) return `List, ${j.length} ${j.length === 1 ? "item" : "items"}`;
  if (j && typeof j === "object") {
    const n = Object.keys(j).length;
    return `Object, ${n} ${n === 1 ? "field" : "fields"}`;
  }
  return "JSON";
}

export function prettyJson(v: string): string {
  const j = parseJson(v);
  return j === undefined ? v : JSON.stringify(j, null, 2);
}

/** The short display text for scalar kinds; lists, JSON and secrets have their own views. */
export function formatValue(value: string, kind: ValueKind, key = ""): string {
  switch (kind) {
    case "empty":
      return "Empty";
    case "bool":
      return parseBool(value) ? "On" : "Off";
    case "number":
      return formatNumber(value.trim());
    case "money":
      return `${formatNumber(value.trim())} ${currencyFromKey(key) ?? ""}`.trim();
    case "duration":
      return formatDuration(value);
    case "json":
      return summarizeJson(value);
    case "secret":
      return "Hidden";
    default:
      return value;
  }
}

/** The opposite boolean in the same words the value already uses: true/false, on/off or yes/no. */
export function toggleBool(v: string): string {
  const s = v.trim().toLowerCase();
  const pairs: Record<string, string> = { true: "false", false: "true", on: "off", off: "on", yes: "no", no: "yes" };
  return pairs[s] ?? "true";
}

/** A check for the edit dialog: null when the value can be saved, else what to fix. */
export function validateValue(value: string, kind: ValueKind): string | null {
  const v = value.trim();
  if (!v) return "Enter a value. To fall back to the default, set it to the default value.";
  if (kind === "json") {
    try {
      JSON.parse(v);
    } catch (e) {
      return `Not valid JSON: ${(e as Error).message}`;
    }
  }
  if ((kind === "number" || kind === "money") && !NUMBER_RE.test(v)) return "Enter a number, like 300 or 7.5.";
  if (kind === "bool" && parseBool(v) === null) return "Use true or false, or on or off.";
  if (kind === "duration" && !DURATION_RE.test(v)) return "Use a duration like 24h, 90m or 1h30m.";
  return null;
}
