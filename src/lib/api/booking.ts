import { apiClient } from "./client";

/** One thing a visitor can book a call about. */
export interface BookingReasonSetting {
  key?: string;
  label: string;
  description?: string;
  /** 0 or missing: the business's meeting length. */
  duration_minutes?: number;
}

export type DayPeriod = { open: string; close: string };

/** A business's booking settings (marketflow-api meetings.BookingSettings). */
export interface BookingSettings {
  duration_minutes: number;
  buffer_minutes: number;
  step_minutes: number;
  min_notice_hours: number;
  max_days_ahead: number;
  closed_dates?: string[];
  /** Weekdays that replace the SSO opening hours; an empty list closes that day. */
  hours_override?: Record<string, DayPeriod[]>;
  reasons: BookingReasonSetting[];
}

export const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

export const bookingApi = {
  get: () => apiClient.get<BookingSettings>("/api/v1/tenant/booking").then((r) => r.data),
  save: (s: BookingSettings) => apiClient.put<BookingSettings>("/api/v1/tenant/booking", s).then((r) => r.data),
};
