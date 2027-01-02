import { apiClient } from "./client";
import type { Activity } from "./activities";
import type { Paginated } from "./types";

export const CONTACT_TYPES = ["customer", "prospect", "recruit", "downline"] as const;
export const LIFECYCLE_STAGES = ["subscriber", "lead", "prospect", "customer", "evangelist"] as const;

/** A contact (marketflow-api ent.Contact). MarketFlow is the customer record of the whole platform. */
export interface Contact {
  id: string;
  email?: string | null;
  phone?: string | null;
  /** Month and day, year optional; null when unknown. */
  birthday?: { month: number; day: number; year?: number; display: string } | null;
  first_name?: string | null;
  last_name?: string | null;
  contact_type: string;
  lifecycle_stage?: string;
  lead_id?: string | null;
  /** The shared person across businesses; its email and phone change only with a code. */
  person_id?: string | null;
  flp_customer_id?: string | null;
  total_cc?: number;
  total_orders?: number;
  last_order_at?: string | null;
  account_id?: string | null;
  product_interests?: string[];
  /** News and offers, per channel. */
  subscribed_email?: boolean;
  subscribed_sms?: boolean;
  /** Why: "default" is greetings only, "turned_off" is nothing (marketflow-api contacts/marketing.go). */
  marketing_basis?: Partial<Record<"email" | "phone", "agreed" | "unrecorded" | "default" | "not_agreed" | "turned_off">>;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at?: string;
}

export type IdentityField = "email" | "phone";

/** One contact whose phone belongs to one person and email to another (platform owner review). */
export interface IdentityConflict {
  contact_id: string;
  tenant_id: string;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  phone_person_id?: string | null;
  email_person_id?: string;
  found_at?: string;
}

export type ConflictAction = "keep_phone_person" | "use_email_person";

export const identityConflictsApi = {
  list: (offset = 0, limit = 50) =>
    apiClient
      .get<{ data: IdentityConflict[] | null; total: number }>("/api/v1/admin/persons/conflicts", { params: { offset, limit } })
      .then((r) => ({ data: r.data.data ?? [], total: r.data.total })),
  resolve: (contactId: string, action: ConflictAction, reason: string) =>
    apiClient.post(`/api/v1/admin/persons/conflicts/${contactId}/resolve`, { action, reason }).then((r) => r.data),
};

export interface ContactUpdate {
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  contact_type?: string;
  subscribed_email?: boolean;
  subscribed_sms?: boolean;
  /** The person asked for no messages at all: no offers and no greetings. */
  opted_out?: boolean;
  /** Leave out to keep the stored birthday; null removes it. */
  birthday?: { month: number; day: number; year?: number } | null;
}

export interface Contact360 {
  contact: Contact;
  open_deals: Array<{ id: string; title: string; value?: number; currency?: string }>;
  won_deals: Array<{ id: string; title: string; value?: number; currency?: string }>;
  activities: Activity[];
  open_tasks: Array<{ id: string; title: string; due_at?: string | null }>;
  meetings: Array<{ id: string; meeting_type: string; scheduled_at: string; status: string }>;
  nurture_active: Array<{ id: string; sequence_id: string; current_step: number }>;
  order_summary?: Record<string, unknown>;
  payment_summary?: Record<string, unknown>;
  loyalty_summary?: Record<string, unknown>;
}

export interface ImportRow {
  external_ref: string;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  contact_type?: string;
  /** "DD/MM" or "DD/MM/YYYY" etc.; the API parses it and fails only that row when unreadable. */
  birthday?: string;
}

export interface ImportResult {
  created: number;
  existing: number;
  /** Matched contacts whose empty fields were filled (update_existing). */
  updated?: number;
  failed: number;
  results: Array<{ external_ref: string; contact_id: string; status: "created" | "existing" | "updated" | "failed" | "skipped_limit"; error?: string }>;
  /** Rows of new people past the plan's max_contacts, not imported (the import stops at the limit). */
  skipped?: number;
  limit_reached?: boolean;
  limit?: number;
  message?: string;
}

/** What the import says when the plan's contact limit stopped it. */
export function importLimitMessage(created: number, limit: number, skipped: number): string {
  return `Imported ${created.toLocaleString()} new contacts. Your plan allows ${limit.toLocaleString()} contacts and that limit was reached, so ${skipped.toLocaleString()} rows were not imported. Choose a bigger plan under Plan and credits to import the rest.`;
}

/** Server limit is 1,000 rows per request (contacts.MaxBulkImportRows); send smaller chunks. */
export const IMPORT_CHUNK = 500;

export const contactsApi = {
  list: (params: { q?: string; contact_type?: string }, page: number, limit = 20) =>
    apiClient
      .get<Paginated<Contact>>("/api/v1/contacts", {
        params: Object.fromEntries(Object.entries({ ...params, page, limit }).filter(([, v]) => v !== undefined && v !== "" && v !== "all")),
      })
      .then((r) => r.data),
  get: (id: string) => apiClient.get<Contact>(`/api/v1/contacts/${id}`).then((r) => r.data),
  // Go encodes empty slices as null; every list here is normalised to [].
  view360: (id: string) =>
    apiClient.get<Contact360>(`/api/v1/contacts/${id}/360`).then(({ data: d }) => ({
      ...d,
      open_deals: d.open_deals ?? [],
      won_deals: d.won_deals ?? [],
      activities: d.activities ?? [],
      open_tasks: d.open_tasks ?? [],
      meetings: d.meetings ?? [],
      nurture_active: d.nurture_active ?? [],
    })),
  update: (id: string, body: ContactUpdate) => apiClient.put<Contact>(`/api/v1/contacts/${id}`, body).then((r) => r.data),
  remove: (id: string) => apiClient.delete(`/api/v1/contacts/${id}`),
  /** Sends a code to the new email or phone of a contact linked to a shared person. */
  identityStart: (id: string, field: IdentityField, value: string) =>
    apiClient.post<{ sent: boolean }>(`/api/v1/contacts/${id}/identity/start`, { field, value }).then((r) => r.data),
  /** Changes the shared email or phone once the customer's code matches. */
  identityConfirm: (id: string, field: IdentityField, value: string, code: string) =>
    apiClient.post<Contact>(`/api/v1/contacts/${id}/identity/confirm`, { field, value, code }).then((r) => r.data),
  merge: (survivorId: string, duplicateIds: string[]) =>
    apiClient.post("/api/v1/contacts/merge", { survivor_id: survivorId, duplicate_ids: duplicateIds }).then((r) => r.data),
  importChunk: (rows: ImportRow[]) =>
    apiClient
      .post<ImportResult>("/api/v1/contacts/bulk-import", {
        contacts: rows.map((r) => ({ ...r, contact_type: r.contact_type || "customer" })),
        // A matched contact gets only its empty fields filled (birthday, names, email); nothing is overwritten.
        update_existing: true,
      })
      .then((r) => r.data),
};

export function contactName(c: Pick<Contact, "first_name" | "last_name" | "email" | "phone">): string {
  const n = `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim();
  return n || c.email || c.phone || "Unnamed contact";
}
