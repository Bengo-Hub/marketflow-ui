/**
 * The period and language a request to the Marketing team carries. Both are written into the
 * request text, so the team's task spec (marketflow-ai promptopt Parse) reads them from the same
 * words the owner sees: "for 14 days", "in Swahili", "in English and Swahili mixed".
 */

export type AdLanguage = "en" | "sw" | "mix";

export const LANGUAGE_OPTIONS: { value: AdLanguage; label: string }[] = [
  { value: "en", label: "English" },
  { value: "sw", label: "Swahili" },
  { value: "mix", label: "English + Swahili" },
];

/** The words a language takes in a request; promptopt reads them back as en, sw or mixed. */
export function languageText(l: AdLanguage): string {
  return l === "sw" ? "Swahili" : l === "mix" ? "English and Swahili mixed" : "English";
}

/** The Studio code for a language the optimiser read (en, sw, mixed), or null. */
export function adLanguageOf(v: unknown): AdLanguage | null {
  if (v === "mixed" || v === "mix") return "mix";
  return v === "en" || v === "sw" ? v : null;
}

/** A brand context's ad language, English when it has none. */
export function brandLanguage(v: unknown): AdLanguage {
  return adLanguageOf(v) ?? "en";
}

// The one list of periods offered anywhere (templates, the "We understood this as" card): 1 to 10
// days, then two weeks, a month and longer (owner, 2026-12-03: short runs are common).
export const PERIOD_DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 30, 60, 90] as const;

/** "1 day", "14 days". */
export function periodLabel(days: number): string {
  return days === 1 ? "1 day" : `${days} days`;
}

export const PERIOD_OPTIONS = PERIOD_DAYS.map(periodLabel);
export const DEFAULT_PERIOD = "7 days";

// A language the request already asks for; a mix is one phrase, so it is matched first.
const languageRe =
  /\b(?:in|kwa)\s+(?:english\s*(?:and|\+|&|na)\s*(?:ki)?swahili(?:\s+mixed)?|(?:ki)?swahili\s*(?:and|\+|&|na)\s*english(?:\s+mixed)?|(?:ki)?swahili|english|kiingereza|kingereza)\b/i;

/** The request with its language set to l: an existing "in ..." phrase is replaced, else added. */
export function withLanguage(text: string, l: AdLanguage): string {
  const phrase = `in ${languageText(l)}`;
  const t = text.trim();
  return languageRe.test(t) ? t.replace(languageRe, phrase) : appendPhrase(t, phrase);
}

// A period the request already names, as promptopt reads it: a number of days, weeks or months
// (its surrounding words such as "for" or "in the last" stay), or a named week or month.
const countRe = /\b\d{1,3}\s*(?:days?|weeks?|months?)\b|\bsiku\s+\d{1,3}\b/i;
const namedRe = /\b(?:this|next|one|a)\s+(?:week|month)\b|\bwiki\s+(?:hii|ijayo|moja)\b/i;

/** The request with its period set to days: an existing period phrase is replaced, else added. */
export function withPeriod(text: string, days: number): string {
  const t = text.trim();
  if (countRe.test(t)) return t.replace(countRe, periodLabel(days));
  if (namedRe.test(t)) return t.replace(namedRe, `the next ${periodLabel(days)}`);
  return appendPhrase(t, `for ${periodLabel(days)}`);
}

function appendPhrase(text: string, phrase: string): string {
  if (!text) return phrase;
  const end = /[.!?]$/.test(text) ? text.slice(-1) : "";
  return `${end ? text.slice(0, -1) : text}, ${phrase}${end}`;
}
