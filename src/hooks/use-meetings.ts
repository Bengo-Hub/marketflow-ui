"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api/errors";
import { meetingListParams, meetingsApi, type MeetingFilters, type MeetingInput, type MeetingView } from "@/lib/api/meetings";

export function useMeetings(view: MeetingView, filters: MeetingFilters, page: number, order?: "asc" | "desc") {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  // The boundary is rounded to the minute so the query key stays stable between renders.
  const now = new Date();
  now.setSeconds(0, 0);
  const params = meetingListParams(view, filters, now, order);
  return useQuery({
    queryKey: ["meetings", orgSlug, params, page],
    queryFn: () => meetingsApi.list(params, page),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

const STATUS_TOAST: Record<string, string> = {
  cancelled: "Meeting cancelled. Google Calendar emails the guest.",
  scheduled: "Meeting restored. Google Calendar emails the guest.",
};

export function useSaveMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: Partial<MeetingInput> & { status?: string } }) =>
      id ? meetingsApi.update(id, data) : meetingsApi.create(data as MeetingInput),
    onSuccess: (m, v) => {
      if (m.calendar_warning) toast.warning(m.calendar_warning);
      else {
        const s = v.data.status;
        toast.success(v.id ? (s ? STATUS_TOAST[s] ?? `Marked ${s.replace("_", " ")}` : "Meeting saved") : "Meeting booked");
      }
      void qc.invalidateQueries({ queryKey: ["meetings"] });
      void qc.invalidateQueries({ queryKey: ["attention"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the meeting")),
  });
}

/** Deletes a meeting for good (admins only), with its Google Calendar event. */
export function useDeleteMeeting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => meetingsApi.remove(id),
    onSuccess: (r) => {
      if (r.calendar_warning) toast.warning(r.calendar_warning);
      else toast.success("Meeting deleted");
      void qc.invalidateQueries({ queryKey: ["meetings"] });
      void qc.invalidateQueries({ queryKey: ["attention"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the meeting")),
  });
}
