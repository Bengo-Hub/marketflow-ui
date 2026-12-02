import { apiClient } from "./client";
import { LIST_PAGE_SIZE, cleanFilters, type Paginated } from "./types";

export const MEETING_TYPES = ["product_demo", "business_opportunity", "follow_up", "onboarding"] as const;
export const MEETING_OUTCOMES = ["completed", "no_show", "cancelled"] as const;
export const MEETING_STATUSES = ["scheduled", ...MEETING_OUTCOMES] as const;

/** Server-side meeting list filters. Dates are RFC3339 or YYYY-MM-DD; q matches the attendee. */
export interface MeetingListParams {
  q?: string;
  status?: string;
  meeting_type?: string;
  date_from?: string;
  date_to?: string;
  /** "asc" lists the soonest first; latest first otherwise. */
  order?: "asc" | "desc";
  /** "existing": booked by an existing customer; "new": everyone else. */
  booker?: MeetingBooker;
}

export type MeetingBooker = "existing" | "new";

/** The page's own filters before the Upcoming or Past boundary is applied. */
export interface MeetingFilters {
  q?: string;
  status?: string;
  meeting_type?: string;
  booker?: MeetingBooker | "";
  from?: string;
  to?: string;
}

/** A scheduled meeting (marketflow-api ent.ScheduledMeeting). */
export interface Meeting {
  id: string;
  lead_id?: string | null;
  contact_id?: string | null;
  meeting_type: string;
  status: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_url?: string | null;
  google_event_link?: string | null;
  attendee_email?: string | null;
  attendee_name?: string | null;
  organizer_email?: string | null;
  notes?: string | null;
  created_at: string;
  /** booking_reason is the business's reason the visitor chose; booking_notes their own note. */
  metadata?: {
    booking_reason?: { key?: string; label?: string };
    booking_notes?: string;
    /** Set when someone the CRM already knows as a customer booked (no new lead was made). */
    existing_customer?: boolean;
    contact_id?: string;
    /** The business the customer owns, for a tenant owner on the platform CRM. */
    linked_tenant_slug?: string;
  } | null;
  /** Set when a cancel or restore could not reach the meeting's Google Calendar event. */
  calendar_warning?: string;
}

export type MeetingView = "upcoming" | "past" | "all";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The list params for a view and the page's filters. Upcoming starts at now (or a later From
 * date), Past ends at now (or an earlier To date), All takes the dates as they are. Plain dates
 * are read as the API reads them (UTC days, To covering the whole day). Upcoming lists the
 * soonest first unless the table's sort says otherwise.
 */
export function meetingListParams(view: MeetingView, f: MeetingFilters, now: Date, order?: "asc" | "desc"): MeetingListParams {
  const nowIso = now.toISOString();
  let date_from = f.from || undefined;
  let date_to = f.to || undefined;
  if (view === "upcoming" && !(date_from && Date.parse(date_from) > now.getTime())) date_from = nowIso;
  if (view === "past" && !(date_to && Date.parse(date_to) + DAY_MS - 1 < now.getTime())) date_to = nowIso;
  return {
    q: f.q || undefined,
    status: f.status || undefined,
    meeting_type: f.meeting_type || undefined,
    booker: f.booker || undefined,
    date_from,
    date_to,
    order: order ?? (view === "upcoming" ? "asc" : "desc"),
  };
}

/** A stretch of time the business is busy with something other than a meeting. */
export interface TimeBlock {
  id: string;
  title: string;
  note?: string;
  start_at: string;
  end_at: string;
  created_by?: string;
  created_at: string;
}

export interface TimeBlockInput {
  title: string;
  note?: string;
  start_at: string;
  end_at: string;
}

export interface MeetingInput {
  scheduled_at: string;
  duration_minutes?: number;
  meeting_type?: string;
  attendee_name?: string;
  attendee_email?: string;
  meeting_url?: string;
  notes?: string;
}

export const meetingsApi = {
  list: (params: MeetingListParams, page: number, limit = LIST_PAGE_SIZE) =>
    apiClient.get<Paginated<Meeting>>("/api/v1/meetings", { params: { ...cleanFilters(params), page, limit } }).then((r) => r.data),
  create: (data: MeetingInput) => apiClient.post<Meeting>("/api/v1/meetings", data).then((r) => r.data),
  update: (id: string, data: Partial<MeetingInput> & { status?: string }) =>
    apiClient.put<Meeting>(`/api/v1/meetings/${id}`, data).then((r) => r.data),
  /** Moves a scheduled meeting with a reason; its Google Calendar invite moves and Google emails the guest. */
  reschedule: (id: string, data: { start_at: string; duration_minutes?: number; reason: string }) =>
    apiClient.post<Meeting>(`/api/v1/meetings/${id}/reschedule`, data).then((r) => r.data),
  /** Busy times booking never offers (a site visit, a planned event). */
  blocks: (params: { from?: string; to?: string } = {}) =>
    apiClient.get<{ data: TimeBlock[]; total: number }>("/api/v1/meetings/blocks", { params: cleanFilters(params) }).then((r) => r.data),
  /** Saves a block; meetings already booked in it stay booked and come back as overlaps. */
  addBlock: (data: TimeBlockInput) =>
    apiClient.post<{ block: TimeBlock; overlaps: Meeting[] }>("/api/v1/meetings/blocks", data).then((r) => r.data),
  removeBlock: (id: string) => apiClient.delete(`/api/v1/meetings/blocks/${id}`).then(() => undefined),
  /** Admins only. Also removes the Google Calendar event. */
  remove: (id: string) =>
    apiClient.delete<{ deleted: boolean; calendar_warning?: string }>(`/api/v1/meetings/${id}`).then((r) => r.data),
};
