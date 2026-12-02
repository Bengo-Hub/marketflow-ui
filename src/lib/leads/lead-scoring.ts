/**
 * Lead scoring rules (owner, 2026-12-02): MarketFlow's rules are every business's default, inherited
 * like shared settings; a business that saves its own uses them instead, and Reset goes back.
 * marketflow-api /tenant/profile/lead-scoring; the checks mirror leadscoring.Validate.
 */

export type ScoringOp = "eq" | "neq" | "in" | "contains" | "gte" | "lte" | "exists" | "missing";

export interface ScoringCondition {
  field: string;
  op: ScoringOp;
  value?: string | number | string[];
}

export interface ScoringRule {
  name: string;
  conditions: ScoringCondition | { conditions: ScoringCondition[] };
  score_delta: number;
  sort_order?: number;
}

export interface LeadScoringResponse {
  rules: ScoringRule[];
  platform: ScoringRule[];
  inherited: boolean;
  fields: string[];
  ops: ScoringOp[];
  can_edit: boolean;
}

export const FIELD_LABELS: Record<string, string> = {
  source: "Where it came from",
  lead_type: "Lead type",
  status: "Status",
  interest: "What they need",
  email: "Email",
  phone: "Phone",
  utm_source: "Ad source (utm_source)",
  utm_medium: "Ad medium (utm_medium)",
  utm_campaign: "Ad campaign (utm_campaign)",
  campaign: "MarketFlow campaign",
  funnel: "Funnel",
  gclid: "Google ad click",
  score: "Score",
};

export const OP_LABELS: Record<ScoringOp, string> = {
  eq: "is",
  neq: "is not",
  in: "is one of",
  contains: "contains",
  gte: "is at least",
  lte: "is at most",
  exists: "is given",
  missing: "is missing",
};

/** Tests that take no value. */
export const NO_VALUE: ScoringOp[] = ["exists", "missing"];

/** The first condition of a rule (the editor edits one condition per rule). */
export function firstCondition(rule: ScoringRule): ScoringCondition {
  const c = rule.conditions as { conditions?: ScoringCondition[] } & ScoringCondition;
  return c.conditions?.[0] ?? c;
}

/** A rule in plain words: "Phone is given: +15". */
export function describeRule(rule: ScoringRule): string {
  const c = firstCondition(rule);
  const value = NO_VALUE.includes(c.op) ? "" : ` ${Array.isArray(c.value) ? c.value.join(", ") : (c.value ?? "")}`;
  const points = rule.score_delta > 0 ? `+${rule.score_delta}` : `${rule.score_delta}`;
  return `${FIELD_LABELS[c.field] ?? c.field} ${OP_LABELS[c.op] ?? c.op}${value}: ${points}`;
}

/** Why the rules cannot be saved, empty when they can (the same checks as the API). */
export function scoringProblems(rules: ScoringRule[]): string[] {
  const out: string[] = [];
  if (rules.length > 50) out.push("At most 50 rules.");
  rules.forEach((r, i) => {
    const label = r.name.trim() || `Rule ${i + 1}`;
    if (!r.name.trim()) out.push(`Rule ${i + 1} needs a name.`);
    if (!Number.isInteger(r.score_delta) || r.score_delta === 0 || r.score_delta < -100 || r.score_delta > 100) {
      out.push(`${label}: points must be a whole number between -100 and 100, not 0.`);
    }
    const c = firstCondition(r);
    if (!NO_VALUE.includes(c.op) && (c.value === undefined || `${c.value}`.trim() === "")) out.push(`${label} needs a value to compare.`);
  });
  return out;
}

/** The highest score the rules can give one lead (positive points add up, capped at 100). */
export function maxScore(rules: ScoringRule[]): number {
  return Math.min(100, rules.reduce((sum, r) => sum + Math.max(0, r.score_delta), 0));
}
