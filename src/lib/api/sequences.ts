import { apiClient } from "./client";
import { LIST_PAGE_SIZE, cleanFilters, type Paginated } from "./types";

/** Server-side sequence list filters (q matches the name; active is "true" or "false"). */
export interface SequenceFilters {
  q?: string;
  trigger_event?: string;
  active?: string;
}

/** Events the worker enrols leads and contacts on (marketflow-api worker consumers). */
export const SEQUENCE_TRIGGERS = [
  { value: "lead.created", label: "When a new lead arrives" },
  { value: "contact.dormant", label: "When a customer goes quiet" },
  { value: "lead.converted", label: "When a lead becomes a customer" },
] as const;

export const STEP_CHANNELS = ["whatsapp", "sms", "email"] as const;

/** Placeholders the worker fills in step text ({{first_name}} and so on, worker/template_vars.go). */
export const TEMPLATE_VARS = [
  "first_name", "last_name", "full_name", "fbo_name", "whatsapp_link", "profile_link", "shop_link", "product_link", "join_link", "booking_link", "testimonial_link",
] as const;

/** One message of a sequence, as the worker reads it. */
export interface SequenceStep {
  delay_hours: number;
  channel: (typeof STEP_CHANNELS)[number];
  subject?: string;
  body?: string;
  template?: string;
}

export interface Sequence {
  id: string;
  name: string;
  trigger_event: string;
  lead_type_filter?: string | null;
  active: boolean;
  steps: SequenceStep[];
  total_enrolled: number;
  total_completed: number;
  /** inherit: the steps are Codevertex's shared wording until this business saves its own (item 76). */
  /** default_follow_up: a customised copy of the default follow-up; inherited: the platform default this business uses (response only); default_for_tenants: the platform template itself. */
  metadata?: { default_follow_up?: boolean; inherit?: boolean; inherited?: boolean; default_for_tenants?: boolean } | null;
  created_at: string;
}

export interface SequenceInput {
  name: string;
  trigger_event: string;
  lead_type_filter?: string;
  active?: boolean;
  steps: SequenceStep[];
}

/** GET /sequences/{id}/analytics: enrolment outcomes. */
export interface EnrollmentStats {
  total_enrolled: number;
  active: number;
  completed: number;
  dropped: number;
  completion_rate: number;
}

/** GET /analytics/sequences/{id}: delivery events reported by notifications-api. */
export interface DeliveryStats {
  counts: Record<string, number>;
  enrollments?: Record<string, number>;
  [k: string]: unknown;
}

export const sequencesApi = {
  list: (filters: SequenceFilters, page: number, limit = LIST_PAGE_SIZE) =>
    apiClient
      .get<Paginated<Sequence>>("/api/v1/sequences", { params: { ...cleanFilters(filters), page, limit } })
      .then((r) => ({ ...r.data, data: (r.data.data ?? []).map((s) => ({ ...s, steps: s.steps ?? [] })) })),
  create: (data: SequenceInput) => apiClient.post<Sequence>("/api/v1/sequences", data).then((r) => r.data),
  update: (id: string, data: Partial<SequenceInput>) => apiClient.put<Sequence>(`/api/v1/sequences/${id}`, data).then((r) => r.data),
  enrollments: (id: string) => apiClient.get<EnrollmentStats>(`/api/v1/sequences/${id}/analytics`).then((r) => r.data),
  delivery: (id: string) => apiClient.get<DeliveryStats>(`/api/v1/analytics/sequences/${id}`).then((r) => r.data),
};

/** The wording badge of a sequence: the platform default a business inherits, the platform template, a customised copy of it, or the business's own sequence. */
export function sequenceWording(s: Pick<Sequence, "metadata">): { label: string; tone: "info" | "neutral" | "primary" } | null {
  const m = s.metadata;
  if (m?.inherited) return { label: "MarketFlow default", tone: "info" };
  if (m?.default_for_tenants) return { label: "Platform template", tone: "primary" };
  if (m?.default_follow_up) return m.inherit ? { label: "Shared wording", tone: "info" } : { label: "Your wording", tone: "neutral" };
  return null;
}
