import { apiClient } from "./client";

/**
 * Social inbox (Sprint 22): Facebook and Instagram comments and DMs, tagged by intent. Contract:
 * marketflow/docs/sprint-plans/sprint-22-social-inbox.md and docs/integrations/social-inbox-apis.md.
 */

const base = "/api/v1/inbox";

export type InboxKind = "comment" | "dm";
export type IntentStatus = "pending" | "tagged" | "untagged" | "flagged";

export interface InboxItem {
  id: string;
  kind: InboxKind;
  platform: "facebook" | "instagram" | "youtube" | "tiktok";
  contact_id: string;
  sender_name?: string;
  text: string;
  at: string;
  intent?: string;
  intent_status: IntentStatus;
  post_id?: string;
  ad_id?: string;
  handled_at?: string;
  replied_at?: string;
  lead_id?: string;
  can_reply: boolean;
  reply_window?: string;
  /** Hidden on the post: only the commenter and their friends still see it. */
  hidden?: boolean;
  /** Deleted from the post; the item stays in the inbox, marked. */
  deleted_at?: string;
  /** A live Facebook Page or Instagram comment, so it can be hidden or deleted. */
  can_moderate?: boolean;
  /** A Facebook or Instagram comment that can still get its one private message (within 7 days). */
  can_private_reply?: boolean;
  /** Why a private message can no longer be sent, when it cannot. */
  private_reply_window?: string;
  private_replied_at?: string;
  /** The answers that went out for this item, oldest first. */
  replies?: InboxReply[];
}

/** One answer threaded under an inbox item. */
export interface InboxReply {
  text: string;
  at: string;
  /** person: someone on the team; vera: the assistant; auto_reply: the automatic answer. */
  by: "person" | "vera" | "auto_reply";
  /** Sent as the one private message to a commenter, not under the comment. */
  private?: boolean;
}

export interface InboxPage {
  data: InboxItem[];
  next_cursor?: string;
  has_more: boolean;
}

export interface InboxFilter {
  kind?: InboxKind;
  /** An intent tag, or "buyer" for every buyer_* tag. */
  intent?: string;
  /** Only items not yet handled (same as handled: false). */
  open?: boolean;
  /** true: only handled; false: only not yet handled. */
  handled?: boolean;
  platform?: "facebook" | "instagram" | "youtube" | "tiktok";
  /** Arrived on or after / on or before this day (YYYY-MM-DD). */
  from?: string;
  to?: string;
}

export const INBOX_PAGE_SIZE = 25;

export const inboxApi = {
  list: (f: InboxFilter, cursor?: string) =>
    apiClient
      .get<InboxPage>(base, {
        params: {
          kind: f.kind,
          intent: f.intent || undefined,
          open: f.open ? "true" : undefined,
          handled: f.handled === undefined ? undefined : String(f.handled),
          platform: f.platform,
          from: f.from || undefined,
          to: f.to || undefined,
          cursor,
          limit: INBOX_PAGE_SIZE,
        },
      })
      .then((r) => r.data),
  reply: (id: string, text: string) => apiClient.post<InboxItem>(`${base}/${id}/reply`, { text }).then((r) => r.data),
  /** The one private message a comment allows, sent to the commenter's inbox within 7 days. */
  privateReply: (id: string, text: string) => apiClient.post<InboxItem>(`${base}/${id}/private-reply`, { text }).then((r) => r.data),
  handled: (id: string) => apiClient.post<InboxItem>(`${base}/${id}/handled`).then((r) => r.data),
  promote: (id: string) => apiClient.post<{ lead_id: string }>(`${base}/${id}/promote`).then((r) => r.data),
  /** Hide or unhide a Facebook Page or Instagram comment on the business's own post. */
  hide: (id: string, hidden: boolean) => apiClient.post<InboxItem>(`${base}/${id}/hide`, { hidden }).then((r) => r.data),
  /** Delete a Facebook Page or Instagram comment from the post; the inbox item stays, marked. */
  remove: (id: string) => apiClient.delete<InboxItem>(`${base}/${id}`).then((r) => r.data),
};

export const INTENT_LABEL: Record<string, string> = {
  buyer_price: "Asks the price",
  buyer_shipping: "Asks about delivery",
  buyer_availability: "Asks if available",
  buyer_other: "Wants to buy",
  support: "Needs help",
  complaint: "Complaint",
  praise: "Praise",
  spam: "Spam",
  other: "Other",
  injection: "Suspicious",
};

export const MAX_REPLY = 1000;
export const MAX_AUTO_REPLY = 500;
export const MAX_COMMENT_PROMPT = 200;
export const DEFAULT_COMMENT_PROMPT = "Thanks for asking. I have sent you the details in a private message.";
