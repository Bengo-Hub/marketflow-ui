import type { Offering } from "@/lib/api/creative";
import { kes } from "@/lib/api/billing";

/**
 * Finds the catalogue item an owner means when they describe an ad in their own words
 * ("Digitika Kids & Teens: coding, robotics and safe AI classes" means the kids and teens
 * courses, such as "Tech Explorers: Digital Creativity & Coding (Ages 6-10)").
 *
 * The match is ranked, not literal: words are compared after plain synonyms are folded
 * together (kids, children and an "Ages 6-10" range all read as kids; coding and programming
 * read as code), and words every item shares count for little. One clear winner is picked;
 * a few close ones are offered as a question; nothing close keeps what the owner wrote.
 */

export type OfferingMatch =
  | { kind: "pick"; offering: Offering }
  | { kind: "ask"; options: Offering[] }
  | { kind: "none" };

export interface MatchInput {
  /** The offering the team read from the request. */
  offering?: string;
  /** The audience the team read, when any ("parents of kids 6 to 16"). */
  audience?: string;
  /** The owner's own words, whole. */
  text?: string;
}

const STOP = new Set(
  "a an and or the for of to in on at with by from our my your their this that these those is are be it its we us you ad ads advert advertisement make want need please new safe best about into get video videos poster posters sale sales sell selling promote promotion".split(
    " ",
  ),
);

// Words folded to one root, so different ways of saying the same thing meet.
const SYNONYMS: Record<string, string> = {
  kids: "kid",
  kid: "kid",
  child: "kid",
  children: "kid",
  childrens: "kid",
  junior: "kid",
  juniors: "kid",
  primary: "kid",
  teen: "teen",
  teens: "teen",
  teenager: "teen",
  teenagers: "teen",
  youth: "teen",
  adolescents: "teen",
  coding: "code",
  coder: "code",
  coders: "code",
  programming: "code",
  programmer: "code",
  code: "code",
  robotics: "robot",
  robot: "robot",
  robots: "robot",
  ai: "ai",
  artificial: "ai",
  class: "course",
  classes: "course",
  course: "course",
  courses: "course",
  lesson: "course",
  lessons: "course",
  program: "course",
  programme: "course",
  programmes: "course",
  programs: "course",
  training: "course",
  bootcamp: "course",
  camp: "course",
};

// Roots that say little on their own: a match on them alone never picks an item.
const GENERIC = new Set(["course", "service", "product", "package", "offer", "kid", "teen"]);

/** Lower case, punctuation gone, accents dropped. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function root(w: string): string {
  if (SYNONYMS[w]) return SYNONYMS[w];
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** An "Ages 6-10" or "6 to 16 years" range reads as kids, teens or both. */
function ageRoots(s: string): string[] {
  const out = new Set<string>();
  for (const m of s.toLowerCase().matchAll(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*(?:years|yrs|y)?/g)) {
    const lo = Number(m[1]);
    const hi = Number(m[2]);
    if (lo > hi || hi > 25) continue;
    if (lo <= 12) out.add("kid");
    if (hi >= 12) out.add("teen");
  }
  return [...out];
}

export function words(s: string | undefined): string[] {
  if (!s) return [];
  const list = normalizeName(s)
    .split(" ")
    .filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w))
    .map(root);
  return [...new Set([...list, ...ageRoots(s)])];
}

/** The parts of a "Name: detail" text, whole first. */
function nameParts(s: string): string[] {
  const parts = [s, ...s.split(":")].map(normalizeName).filter(Boolean);
  return [...new Set(parts)];
}

function exactMatch(input: MatchInput, offerings: Offering[]): Offering | undefined {
  const whole = normalizeName(input.offering ?? "");
  if (!whole) return undefined;
  const wanted = new Set(nameParts(input.offering ?? ""));
  // The item's whole name is the request or one side of its ':', or the request is one side of the item's.
  return offerings.find((o) => wanted.has(normalizeName(o.name))) ?? offerings.find((o) => nameParts(o.name).includes(whole));
}

// A clear winner scores at least this much more than the next item.
const LEAD = 1.5;

/** Score each item against the request; words most items share weigh little (idf). */
export function scoreOfferings(input: MatchInput, offerings: Offering[]): { offering: Offering; score: number; strong: boolean }[] {
  const query = new Set([...words(input.offering), ...words(input.audience), ...words(input.text)]);
  const docs = offerings.map((o) => ({ name: new Set(words(o.name)), body: new Set(words(o.description)) }));
  const n = offerings.length;
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set([...d.name, ...d.body])) df.set(w, (df.get(w) ?? 0) + 1);
  return offerings.map((offering, i) => {
    let score = 0;
    let strong = false;
    for (const w of query) {
      const idf = Math.log(1 + n / (df.get(w) ?? 1));
      const weight = GENERIC.has(w) ? 0.5 : 1;
      if (docs[i].name.has(w)) {
        score += 2 * idf * weight;
        if (!GENERIC.has(w)) strong = true;
      } else if (docs[i].body.has(w)) {
        score += idf * weight;
      }
    }
    return { offering, score, strong };
  });
}

/**
 * The item the owner means: an exact name (case and punctuation aside, either side of a ':')
 * first; then one item that clearly leads on a real word; then up to three close ones to ask
 * about, best first; otherwise none.
 */
export function matchOffering(input: MatchInput, offerings: Offering[]): OfferingMatch {
  if (offerings.length === 0) return { kind: "none" };
  const exact = exactMatch(input, offerings);
  if (exact) return { kind: "pick", offering: exact };
  const ranked = scoreOfferings(input, offerings)
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  // An item needs a real (not generic) word in its name, or two matched words, to count at all.
  const min = Math.log(1 + offerings.length) * 1.5;
  const fit = ranked.filter((r) => r.strong || r.score >= min);
  if (fit.length === 0) return { kind: "none" };
  const [best, next] = fit;
  // A request for both kids and teens ("Kids & Teens") with a course for each is a question,
  // however far one leads.
  const query = new Set([...words(input.offering), ...words(input.text)]);
  const ages = (o: Offering) => new Set(words(o.name).filter((w) => w === "kid" || w === "teen"));
  const bothAges =
    query.has("kid") && query.has("teen") && fit.some((r) => ages(r.offering).has("kid")) && fit.some((r) => ages(r.offering).has("teen"));
  if (!bothAges && best.strong && (!next || best.score >= next.score * LEAD)) return { kind: "pick", offering: best.offering };
  const close = fit.filter((r) => r.score >= best.score / 2 || (bothAges && ages(r.offering).size > 0)).slice(0, 3);
  return { kind: "ask", options: close.map((r) => r.offering) };
}

/** A few words worth searching the catalogue for, so items past the first page are seen too. */
export function searchTerms(input: MatchInput, max = 4): string[] {
  const out: string[] = [];
  const raw = normalizeName([input.offering, input.text].filter(Boolean).join(" "))
    .split(" ")
    .filter((w) => w.length >= 4 && !STOP.has(w) && !GENERIC.has(root(w)) && !/^\d+$/.test(w));
  for (const w of raw) if (!out.includes(w)) out.push(w);
  return out.slice(0, max);
}

/**
 * The offering as the owner wrote it. The team sometimes reads only the part after a ':'
 * ("coding, robotics and safe AI classes" out of "Digitika Kids & Teens: coding, ..."); the
 * name before the ':' is put back.
 */
export function fullOfferingName(text: string, extracted: string): string {
  const e = extracted.trim();
  if (!e || e.includes(":")) return e;
  const at = text.toLowerCase().indexOf(e.toLowerCase());
  if (at <= 0) return e;
  const before = text.slice(0, at).match(/([^.;\n:]{2,80}):\s*$/);
  if (!before) return e;
  const name = before[1].replace(/^.*\b(?:for|about|of|promote|advertise)\s+/i, "").trim();
  return name ? `${name}: ${e}` : e;
}

/**
 * The ad name for an offering plus " ad": a catalogue item keeps its whole name; a name the owner
 * typed as "Program: detail" is named after the program (the part before the ':').
 */
export function adNameFor(name: string, short = false): string {
  const n = name.trim();
  if (!n) return "";
  const head = short && n.includes(":") ? n.split(":")[0].trim() : "";
  return `${head || n} ad`;
}

// The people who choose for a kids' or teens' offering.
const DECIDERS = new Set(["parent", "school", "guardian", "mother", "father", "mum", "mom", "dad", "family", "teacher", "student", "kid", "teen", "pupil"]);

/**
 * The brand's audiences that fit one offering, best first. An offering for an age group (a kids'
 * course) fits only the people who choose it (parents, schools, the age group itself); any
 * other offering fits an audience that shares a real word with its name or description. With
 * no offering every audience is kept.
 */
export function audiencesFor(audiences: string[], offering: { name?: unknown; description?: unknown } | null): string[] {
  const name = typeof offering?.name === "string" ? offering.name : "";
  if (!name) return audiences;
  const desc = typeof offering?.description === "string" ? offering.description : "";
  const own = new Set([...words(name), ...words(desc)]);
  const aged = own.has("kid") || own.has("teen");
  const scored = audiences.map((a, i) => {
    const w = words(a);
    let score = 0;
    for (const x of w) {
      if (aged && DECIDERS.has(x)) score += 2;
      else if (!aged && own.has(x) && !GENERIC.has(x)) score += 1;
    }
    return { a, i, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((x, y) => y.score - x.score || x.i - y.i)
    .map((s) => s.a);
}

/**
 * The one way a catalogue item is shown in an offering picker (the Studio's ad form and the
 * marketing team's template dialog): the name, the price or "Promotion" as the hint, and the
 * description or end date as the second line. The value is "source:source_id".
 */
export function offeringOption(o: Offering): { value: string; label: string; hint?: string; description?: string } {
  const promo = o.type === "PROMOTION";
  return {
    value: offeringKey(o),
    label: o.name,
    hint: promo ? "Promotion" : o.price != null ? kes(o.price) : o.sku,
    description: promo && o.ends_at ? `Ends ${new Date(o.ends_at).toLocaleDateString("en-KE", { dateStyle: "medium" })}` : o.description,
  };
}

/** The picker value of a catalogue item. */
export function offeringKey(o: Offering): string {
  return `${o.source}:${o.source_id}`;
}

/** A catalogue item as the words a request carries: "Name (KES 8,000): description". */
export function offeringText(o: Offering): string {
  const price = o.type !== "PROMOTION" && o.price != null ? ` (${kes(o.price)})` : "";
  const desc = (o.description ?? "").replace(/\s+/g, " ").trim();
  return desc ? `${o.name}${price}: ${desc.length > 240 ? `${desc.slice(0, 240).replace(/\s+\S*$/, "")}...` : desc}` : `${o.name}${price}`;
}
