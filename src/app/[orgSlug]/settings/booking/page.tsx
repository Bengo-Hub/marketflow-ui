"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Plus, Save, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AdminOnly } from "@/components/layout/admin-only";
import { ErrorState, Field, GlassPanel, PageHeader, humanize } from "@/components/ui-kit";
import { apiErrorMessage } from "@/lib/api/errors";
import { WEEKDAYS, bookingApi, type BookingReasonSetting, type BookingSettings, type DayPeriod } from "@/lib/api/booking";

/**
 * Settings > Booking (owner 2026-11-29): when customers can book a call, for what and for how
 * long. Days follow the business's opening hours in the SSO unless a day is changed here.
 */
export default function BookingSettingsPage() {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const q = useQuery({ queryKey: ["booking-settings", orgSlug], queryFn: bookingApi.get, staleTime: 30_000 });
  if (q.error) return <ErrorState message="Could not load the booking settings." onRetry={() => void q.refetch()} />;
  if (q.isLoading || !q.data) return <div className="glass mx-auto h-64 max-w-3xl animate-pulse rounded-[1.25rem]" aria-busy />;
  return <BookingForm key={q.dataUpdatedAt} data={q.data} />;
}

function BookingForm({ data }: { data: BookingSettings }) {
  const { orgSlug } = useParams<{ orgSlug: string }>();
  const qc = useQueryClient();
  const [s, setS] = useState<BookingSettings>({ ...data, closed_dates: data.closed_dates ?? [], hours_override: data.hours_override ?? {} });
  const [newDate, setNewDate] = useState("");
  const save = useMutation({
    mutationFn: () => bookingApi.save(s),
    onSuccess: () => {
      toast.success("Booking settings saved");
      void qc.invalidateQueries({ queryKey: ["booking-settings", orgSlug] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the booking settings")),
  });
  const num = (k: keyof BookingSettings) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) || 0 });
  const setReason = (i: number, r: Partial<BookingReasonSetting>) =>
    setS({ ...s, reasons: s.reasons.map((x, j) => (j === i ? { ...x, ...r } : x)) });
  const hours = s.hours_override ?? {};
  const setDay = (day: string, p: DayPeriod[] | undefined) => {
    const next = { ...hours };
    if (p === undefined) delete next[day];
    else next[day] = p;
    setS({ ...s, hours_override: next });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader icon={<CalendarClock />} title="Booking" description="When customers can book a call with you, what for, and how long each call is." />
      <AdminOnly notice>
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <GlassPanel title="Calls">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Call length (minutes)" htmlFor="b-dur" hint="Each reason can have its own.">
                <Input id="b-dur" type="number" min={15} max={240} value={s.duration_minutes} onChange={num("duration_minutes")} />
              </Field>
              <Field label="Gap between calls (minutes)" htmlFor="b-buf" hint="Free time kept before and after each call.">
                <Input id="b-buf" type="number" min={0} max={120} value={s.buffer_minutes} onChange={num("buffer_minutes")} />
              </Field>
              <Field label="Start times every (minutes)" htmlFor="b-step">
                <Input id="b-step" type="number" min={5} max={240} value={s.step_minutes} onChange={num("step_minutes")} />
              </Field>
              <Field label="Notice needed (hours)" htmlFor="b-notice" hint="How soon a call can be booked.">
                <Input id="b-notice" type="number" min={0} max={336} value={s.min_notice_hours} onChange={num("min_notice_hours")} />
              </Field>
              <Field label="Bookable up to (days ahead)" htmlFor="b-ahead">
                <Input id="b-ahead" type="number" min={1} max={365} value={s.max_days_ahead} onChange={num("max_days_ahead")} />
              </Field>
            </div>
          </GlassPanel>

          <GlassPanel title="What customers can book">
            <p className="mb-3 text-sm text-muted-foreground">Name each kind of call, for example a POS demo or a gift registry consultation, and say what it covers.</p>
            <div className="space-y-3">
              {s.reasons.map((r, i) => (
                <div key={r.key ?? i} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_8rem_auto]">
                  <Input aria-label="Name" placeholder="POS demo" maxLength={80} value={r.label} onChange={(e) => setReason(i, { label: e.target.value })} />
                  <Input aria-label="Minutes" type="number" min={0} max={240} placeholder="Minutes" value={r.duration_minutes || ""} onChange={(e) => setReason(i, { duration_minutes: Number(e.target.value) || 0 })} />
                  <Button type="button" variant="ghost" aria-label={`Remove ${r.label || "reason"}`} disabled={s.reasons.length <= 1} onClick={() => setS({ ...s, reasons: s.reasons.filter((_, j) => j !== i) })}>
                    <Trash2 />
                  </Button>
                  <Textarea aria-label="What it covers" className="sm:col-span-3" rows={2} maxLength={300} placeholder="A walk through sales, stock and reports on your own data." value={r.description ?? ""} onChange={(e) => setReason(i, { description: e.target.value })} />
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" className="mt-3" disabled={s.reasons.length >= 20} onClick={() => setS({ ...s, reasons: [...s.reasons, { label: "" }] })}>
              <Plus /> Add a reason
            </Button>
          </GlassPanel>

          <GlassPanel title="Days and hours">
            <p className="mb-3 text-sm text-muted-foreground">Days follow your opening hours in your Codevertex account. Change a day here only for calls.</p>
            <div className="divide-y divide-border">
              {WEEKDAYS.map((day) => {
                const p = hours[day];
                return (
                  <div key={day} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="w-28 text-sm font-medium">{humanize(day)}</span>
                    {p === undefined && (
                      <>
                        <span className="text-sm text-muted-foreground">Opening hours</span>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setDay(day, [{ open: "09:00", close: "17:00" }])}>Set call hours</Button>
                      </>
                    )}
                    {p !== undefined && p.length === 0 && (
                      <>
                        <span className="text-sm text-muted-foreground">No calls</span>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setDay(day, undefined)}>Use opening hours</Button>
                      </>
                    )}
                    {p !== undefined && p.length > 0 && (
                      <>
                        <Input aria-label={`${day} from`} type="time" className="w-32" value={p[0].open} onChange={(e) => setDay(day, [{ ...p[0], open: e.target.value }])} />
                        <span className="text-sm">to</span>
                        <Input aria-label={`${day} until`} type="time" className="w-32" value={p[0].close} onChange={(e) => setDay(day, [{ ...p[0], close: e.target.value }])} />
                        <Button type="button" size="sm" variant="ghost" onClick={() => setDay(day, [])}>No calls</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setDay(day, undefined)}>Use opening hours</Button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </GlassPanel>

          <GlassPanel title="Closed dates">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Add a date" htmlFor="b-closed">
                <Input id="b-closed" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} />
              </Field>
              <Button
                type="button"
                variant="outline"
                disabled={!newDate || (s.closed_dates ?? []).includes(newDate)}
                onClick={() => {
                  setS({ ...s, closed_dates: [...(s.closed_dates ?? []), newDate].sort() });
                  setNewDate("");
                }}
              >
                <Plus /> Add
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(s.closed_dates ?? []).map((d) => (
                <span key={d} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-sm">
                  {d}
                  <button type="button" aria-label={`Remove ${d}`} onClick={() => setS({ ...s, closed_dates: (s.closed_dates ?? []).filter((x) => x !== d) })}>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
              {(s.closed_dates ?? []).length === 0 && <span className="text-sm text-muted-foreground">None</span>}
            </div>
          </GlassPanel>

          <Button type="submit" disabled={save.isPending || s.reasons.some((r) => !r.label.trim())}>
            <Save /> {save.isPending ? "Saving..." : "Save booking settings"}
          </Button>
        </form>
      </AdminOnly>
    </div>
  );
}
