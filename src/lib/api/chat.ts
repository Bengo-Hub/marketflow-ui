import { aiClient } from "./client";
import { apiErrorMessage } from "./errors";
import { marketingOsApi, type AskResponse } from "./marketing-os";

/** What marketflow-ai says about an answer before the text arrives (the "meta" event). */
export interface ChatMeta {
  intent?: string;
  confidence?: number;
  sources?: number;
  model?: string;
  cached?: boolean;
  /** The conversation id (in the stream since marketflow-ai e4daad5; the plain reply always has it). */
  session_id?: string;
  /** Marketing-law notes on the answer (signed-in people only; marketflow-ai f55bd72). */
  review_notes?: string[];
}

export interface ChatTurn {
  question: string;
  sessionId?: string;
  businessType?: string;
}

export interface ChatHandlers {
  onMeta?: (meta: ChatMeta) => void;
  /** The answer so far. A compliance rewrite replaces it, so always render this whole value. */
  onText: (text: string) => void;
  /** Marketing-law notes on the finished answer: advice for the owner, sent once at the end. */
  onReview?: (notes: string[]) => void;
  /** The team's whole answer, for its Studio hand-offs (a video, a poster, posts to schedule). */
  onResult?: (res: AskResponse) => void;
}

/** Thrown for a refused or failed turn; `status` 402 means the AI credits are used up. */
export class ChatError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "ChatError";
  }
}

/** marketflow-ai rejects longer questions (chat.go). */
export const MAX_QUESTION = 1000;

/** Human labels for marketflow-ai intents (internal/ai/router.go). */
export const INTENT_LABEL: Record<string, string> = {
  simple_faq: "Quick answer",
  product_qa: "Product question",
  business_opportunity: "Business opportunity",
  recruitment: "Recruitment",
  task_execute: "Task",
  service_inquiry: "Services",
  course_inquiry: "Courses",
  support_request: "Support",
  data_query: "Your data",
  integration_interest: "Integrations",
  escalate: "Handed to a person",
};

/** What the stream is doing while no text has arrived yet. */
export function phaseFor(intent?: string): string {
  if (intent === "task_execute") return "Writing it up";
  if (intent === "product_qa") return "Checking your facts and answers";
  if (intent === "data_query") return "Looking at your data";
  return "Writing an answer";
}

/**
 * Erases a conversation's stored history (marketflow-ai 84d29f9: empties and closes
 * the session, 204 even for an unknown id). A failure is ignored; the screen is cleared anyway.
 */
export function clearSession(orgSlug: string, sessionId: string): Promise<void> {
  return aiClient
    .delete(`/api/v1/chat/sessions/${encodeURIComponent(sessionId)}`, { headers: { "X-Tenant-ID": orgSlug } })
    .then(() => undefined, () => undefined);
}

/** Removes the n-th stored question and answer (0-based); later turns shift down by one. A failure is ignored, as in clearSession. */
export function deleteTurn(orgSlug: string, sessionId: string, turn: number): Promise<void> {
  return aiClient
    .delete(`/api/v1/chat/sessions/${encodeURIComponent(sessionId)}/turns/${turn}`, { headers: { "X-Tenant-ID": orgSlug } })
    .then(() => undefined, () => undefined);
}

/**
 * Rates the n-th stored answer (0-based). A first helpful rating offers the question and answer to
 * the business as a suggested FAQ, which it approves on the knowledge base page.
 */
export function rateTurn(orgSlug: string, sessionId: string, turn: number, helpful: boolean): Promise<void> {
  return aiClient
    .post(`/api/v1/chat/sessions/${encodeURIComponent(sessionId)}/turns/${turn}/feedback`, { helpful }, { headers: { "X-Tenant-ID": orgSlug } })
    .then(() => undefined);
}

/**
 * One signed-in chat turn through the Marketing team (owner 2026-11-30: every signed-in chat
 * point asks the team). Vera answers herself when she can, inside the free chat allowance;
 * work that needs a specialist is charged as team work. The conversation is the page's own
 * session, so its turn numbers match this page's list for ratings and deletes.
 */
export async function teamChat(turn: ChatTurn, h: ChatHandlers & { onProgress?: (label: string) => void }, signal: AbortSignal): Promise<void> {
  let res;
  try {
    res = await marketingOsApi.askStream({ text: turn.question, session_id: turn.sessionId }, (p) => h.onProgress?.(p.label));
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status;
    throw new ChatError(apiErrorMessage(e, "The assistant could not answer. Try again."), status);
  }
  if (signal.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError" });
  if (res.session_id) h.onMeta?.({ session_id: res.session_id });
  h.onText(res.reply || res.answer || "Your marketing team finished. Open the Marketing team page to see it.");
  if (res.answer_review_notes?.length) h.onReview?.(res.answer_review_notes);
  h.onResult?.(res);
}
