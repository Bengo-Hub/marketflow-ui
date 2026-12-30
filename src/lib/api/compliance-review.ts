/**
 * Words the compliance gate holds back (marketflow-api internal/platform/compliance): approving an
 * ad, posting, boosting, a campaign, a sequence and a lead page all answer 409 compliance_review
 * with what was found, an honest wording where there is one, and whether this person may go on with
 * a reason. The API client asks the shell's one window (components/compliance/review-window.tsx) and
 * sends the request again with the answer, so no page needs its own handling.
 */
export const COMPLIANCE_REVIEW = "compliance_review";

export interface ComplianceFinding {
  /** banned, legal, restricted, proof or quality. */
  class: string;
  /** The text it is in: "headline", "caption", "message 2 body". */
  line: string;
  quote?: string;
  reason: string;
  fix?: string;
  /** Nobody can go on with this one. */
  blocks: boolean;
}

export interface ComplianceReview {
  status: "blocked" | "quality";
  findings: ComplianceFinding[];
  /** An honest wording for each flagged line that has one. */
  rewrite: Record<string, string>;
  mayOverride: boolean;
  /** The fewest letters a reason may have. */
  minReason: number;
  /** The route under /api/v1 that has the team put the words right, "" when there is none. */
  correct: string;
}

type Body = Record<string, unknown>;

/** The gate's findings in a failed request, or null for any other failure. */
export function complianceReviewOf(e: unknown): ComplianceReview | null {
  const res = (e as { response?: { status?: number; data?: { code?: unknown; details?: Record<string, unknown> } } } | null)?.response;
  if (res?.status !== 409 || res.data?.code !== COMPLIANCE_REVIEW) return null;
  const d = res.data.details ?? {};
  return {
    status: d.status === "quality" ? "quality" : "blocked",
    findings: Array.isArray(d.findings) ? (d.findings as ComplianceFinding[]) : [],
    rewrite: (d.rewrite as Record<string, string> | null) ?? {},
    mayOverride: d.may_override === true,
    minReason: typeof d.min_reason === "number" ? d.min_reason : 5,
    correct: typeof d.correct === "string" ? d.correct : "",
  };
}

/** Lines whose field in the request has another name. */
const FIELD: Record<string, string> = { "ad text": "message", email: "email_body", "whatsapp welcome": "welcome" };

const snake = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "_");

/** Where a line's text is in the request, or null when the request does not carry it. */
function placeOf(body: Body, line: string): [Body, string] | null {
  const key = FIELD[line.trim().toLowerCase()] ?? snake(line);
  const step = /^(?:message|block)\s+(\d+)\s+(.+)$/.exec(line);
  const spots: [unknown, string][] = [
    [body, key],
    [body.metadata, key],
  ];
  if (step && Array.isArray(body.steps)) spots.push([body.steps[Number(step[1]) - 1], snake(step[2])]);
  for (const [holder, name] of spots) {
    if (holder && typeof holder === "object" && typeof (holder as Body)[name] === "string") return [holder as Body, name];
  }
  return null;
}

/** The request with the honest wording in place of every flagged line, or null when one has none. */
export function honestBody(body: Body, review: ComplianceReview): Body | null {
  const out = structuredClone(body);
  if (review.findings.length === 0) return null;
  for (const line of new Set(review.findings.map((f) => f.line))) {
    const place = placeOf(out, line);
    const text = review.rewrite[line];
    if (!place || !text) return null;
    place[0][place[1]] = text;
  }
  return out;
}

/** The team corrected the ad itself, so the held-back request is not sent again. */
export const CORRECTED = "corrected";
/** What the page that sent the request then says in place of the finding. */
export const CORRECTED_LINE = "Nothing went out yet. Go on with the corrected version.";

/** What the person decided: the request to send in its place, or null to go back and edit. */
export type ComplianceAnswer = Body | typeof CORRECTED | null;

export interface ComplianceQuestion {
  review: ComplianceReview;
  /** The request with the honest wording, null when the page has to be edited by hand. */
  honest: Body | null;
  /** The request with a reason. */
  withReason: (reason: string) => Body;
  answer: (a: ComplianceAnswer) => void;
}

type Asker = (q: ComplianceQuestion) => void;
let asker: Asker | null = null;

/** The shell's window takes the questions; returns the unsubscribe. */
export function onComplianceQuestion(fn: Asker): () => void {
  asker = fn;
  return () => {
    if (asker === fn) asker = null;
  };
}

/** A request's JSON body as an object: {} for none, null for a file upload or anything else. */
function bodyOf(data: unknown): Body | null {
  if (data === undefined || data === null || data === "") return {};
  if (typeof data === "string") {
    try {
      const v: unknown = JSON.parse(data);
      return v && typeof v === "object" && !Array.isArray(v) ? (v as Body) : null;
    } catch {
      return null;
    }
  }
  return Object.getPrototypeOf(data) === Object.prototype ? (data as Body) : null;
}

/** Asks the person about a held-back request. Null when there is nothing to send in its place. */
export function askCompliance(review: ComplianceReview, data: unknown): Promise<ComplianceAnswer> {
  const body = bodyOf(data);
  const ask = asker;
  if (!ask || !body) return Promise.resolve(null);
  return new Promise((resolve) =>
    ask({ review, honest: honestBody(body, review), withReason: (reason) => ({ ...body, override_reason: reason }), answer: resolve }),
  );
}
